# 研修受講管理の土台を Web API で作る：発行者、ソリューション、3 テーブル (社員・研修・受講記録)、フォーム、ビュー、サイト マップ、モデル駆動型アプリ、サンプル データ
# 何度実行してもよいように、すでにあるものは作らない
import io
import sys
import time
import uuid

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

from api import APP_UNIQUE_NAME, BASE, PUBLISHER_PREFIX, SOLUTION, call, find_app, step

IN_SOLUTION = {"MSCRM.SolutionUniqueName": SOLUTION}
OPTION_PREFIX = 31415


def label(text):
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.Label",
        "LocalizedLabels": [
            {
                "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel",
                "Label": text,
                "LanguageCode": 1041,
            }
        ],
    }


def required(level):
    return {"Value": level, "CanBeChanged": True}


def guid():
    return "{" + str(uuid.uuid4()) + "}"


def values(path):
    return step("GET " + path.split("?")[0], call("GET", path))["value"]


def wait_for(label_text, path, ready):
    """作った直後の定義はすぐには読めないことがあるので、読めるまで 5 秒おきに試す (最長 2 分)。"""
    response = None
    for _ in range(24):
        status, response = call("GET", path)
        if status < 300 and isinstance(response, dict) and ready(response):
            print(f"{label_text}: {status}", flush=True)
            return response
        time.sleep(5)
    sys.exit(f"{label_text}: 2 分待っても読めませんでした。{response}")


# --- 1. 発行者とソリューション ---
publishers = values(f"publishers?$select=publisherid&$filter=customizationprefix eq '{PUBLISHER_PREFIX}'")
if not publishers:
    step(
        "発行者を作る",
        call(
            "POST",
            "publishers",
            {
                "uniquename": "zennsample",
                "friendlyname": "Zenn Sample",
                "customizationprefix": PUBLISHER_PREFIX,
                "customizationoptionvalueprefix": OPTION_PREFIX,
            },
        ),
    )
    publishers = values(f"publishers?$select=publisherid&$filter=customizationprefix eq '{PUBLISHER_PREFIX}'")

if not values(f"solutions?$select=solutionid&$filter=uniquename eq '{SOLUTION}'"):
    step(
        "ソリューションを作る",
        call(
            "POST",
            "solutions",
            {
                "uniquename": SOLUTION,
                "friendlyname": "Zenn Training Matrix",
                "version": "1.0.0.0",
                "publisherid@odata.bind": f"/publishers({publishers[0]['publisherid']})",
            },
        ),
    )


def ensure_entity(logical, schema, display, desc, primary_schema, primary_display, max_len=200):
    status, response = call("GET", f"EntityDefinitions(LogicalName='{logical}')?$select=ObjectTypeCode")
    if status >= 300 or not isinstance(response, dict):
        step(
            f"テーブルを作る {logical}",
            call(
                "POST",
                "EntityDefinitions",
                {
                    "@odata.type": "Microsoft.Dynamics.CRM.EntityMetadata",
                    "SchemaName": schema,
                    "DisplayName": label(display),
                    "DisplayCollectionName": label(display),
                    "Description": label(desc),
                    "OwnershipType": "UserOwned",
                    "HasActivities": False,
                    "HasNotes": False,
                    "IsActivity": False,
                    "Attributes": [
                        {
                            "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
                            "SchemaName": primary_schema,
                            "IsPrimaryName": True,
                            "MaxLength": max_len,
                            "RequiredLevel": required("ApplicationRequired"),
                            "DisplayName": label(primary_display),
                            "FormatName": {"Value": "Text"},
                        }
                    ],
                },
                IN_SOLUTION,
            ),
        )
        response = wait_for(
            f"テーブルの定義を読む {logical}",
            f"EntityDefinitions(LogicalName='{logical}')?$select=ObjectTypeCode",
            lambda r: bool(r.get("ObjectTypeCode")),
        )
    else:
        print(f"テーブルあり {logical}", flush=True)
    return response["ObjectTypeCode"]


def ensure_columns(logical, columns):
    attrs = wait_for(
        f"列一覧を読む {logical}",
        f"EntityDefinitions(LogicalName='{logical}')/Attributes?$select=LogicalName",
        lambda r: "value" in r,
    )["value"]
    existing = {a["LogicalName"] for a in attrs}
    for col in columns:
        if col["SchemaName"].lower() not in existing:
            step(
                f"列を作る {logical}.{col['SchemaName']}",
                call("POST", f"EntityDefinitions(LogicalName='{logical}')/Attributes", col, IN_SOLUTION),
            )


def ensure_lookup(referencing, referenced, rel_schema, attr_schema, display):
    attrs = wait_for(
        f"列一覧を読む {referencing}",
        f"EntityDefinitions(LogicalName='{referencing}')/Attributes?$select=LogicalName",
        lambda r: "value" in r,
    )["value"]
    existing = {a["LogicalName"] for a in attrs}
    if attr_schema.lower() in existing:
        return
    body = {
        "@odata.type": "Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata",
        "SchemaName": rel_schema,
        "ReferencedEntity": referenced,
        "ReferencingEntity": referencing,
        "CascadeConfiguration": {
            "Assign": "NoCascade",
            "Delete": "RemoveLink",
            "Merge": "NoCascade",
            "Reparent": "NoCascade",
            "Share": "NoCascade",
            "Unshare": "NoCascade",
        },
        "Lookup": {
            "@odata.type": "Microsoft.Dynamics.CRM.LookupAttributeMetadata",
            "SchemaName": attr_schema,
            "DisplayName": label(display),
            "RequiredLevel": required("ApplicationRequired"),
        },
    }
    step(f"ルックアップを作る {referencing}.{attr_schema}", call("POST", "RelationshipDefinitions", body, IN_SOLUTION))


# --- 2. テーブルと列 ---
otc_emp = ensure_entity("zenn_employee", "zenn_Employee", "社員", "研修を受講する社員", "zenn_Name", "氏名", 100)
dept_opts = [{"Value": OPTION_PREFIX * 10000 + 100 + i, "Label": label(t)} for i, t in enumerate(["開発部", "営業部", "サポート部", "コーポレート部"])]
ensure_columns(
    "zenn_employee",
    [
        {
            "@odata.type": "Microsoft.Dynamics.CRM.PicklistAttributeMetadata",
            "SchemaName": "zenn_Department",
            "DisplayName": label("部署"),
            "RequiredLevel": required("ApplicationRequired"),
            "OptionSet": {"@odata.type": "Microsoft.Dynamics.CRM.OptionSetMetadata", "IsGlobal": False, "OptionSetType": "Picklist", "Options": dept_opts},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
            "SchemaName": "zenn_Role",
            "MaxLength": 100,
            "DisplayName": label("職種"),
            "RequiredLevel": required("None"),
            "FormatName": {"Value": "Text"},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
            "SchemaName": "zenn_Email",
            "MaxLength": 200,
            "DisplayName": label("メール"),
            "RequiredLevel": required("None"),
            "FormatName": {"Value": "Email"},
        },
    ],
)

otc_trn = ensure_entity("zenn_training", "zenn_Training", "研修", "社内で実施する研修コース", "zenn_Name", "研修名", 200)
cat_opts = [{"Value": OPTION_PREFIX * 10000 + 200 + i, "Label": label(t)} for i, t in enumerate(["セキュリティ", "コンプライアンス", "技術・クラウド", "業務・マネジメント"])]
ensure_columns(
    "zenn_training",
    [
        {
            "@odata.type": "Microsoft.Dynamics.CRM.PicklistAttributeMetadata",
            "SchemaName": "zenn_Category",
            "DisplayName": label("カテゴリ"),
            "RequiredLevel": required("ApplicationRequired"),
            "OptionSet": {"@odata.type": "Microsoft.Dynamics.CRM.OptionSetMetadata", "IsGlobal": False, "OptionSetType": "Picklist", "Options": cat_opts},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.BooleanAttributeMetadata",
            "SchemaName": "zenn_IsRequired",
            "DisplayName": label("必須"),
            "RequiredLevel": required("None"),
            "DefaultValue": True,
            "OptionSet": {
                "@odata.type": "Microsoft.Dynamics.CRM.BooleanOptionSetMetadata",
                "TrueOption": {"Value": 1, "Label": label("必須")},
                "FalseOption": {"Value": 0, "Label": label("任意")},
            },
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.DateTimeAttributeMetadata",
            "SchemaName": "zenn_DueDate",
            "DisplayName": label("受講期限"),
            "RequiredLevel": required("None"),
            "Format": "DateOnly",
            "DateTimeBehavior": {"Value": "DateOnly"},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.IntegerAttributeMetadata",
            "SchemaName": "zenn_DurationMin",
            "DisplayName": label("所要時間 (分)"),
            "RequiredLevel": required("None"),
            "MinValue": 5,
            "MaxValue": 480,
            "Format": "None",
        },
    ],
)

otc_enr = ensure_entity("zenn_enrollment", "zenn_Enrollment", "受講記録", "社員と研修の関連と受講状態を持つ中間テーブル", "zenn_Name", "記録名", 200)
status_opts = [{"Value": OPTION_PREFIX * 10000 + 300 + i, "Label": label(t)} for i, t in enumerate(["未受講", "受講中", "完了"])]
ensure_columns(
    "zenn_enrollment",
    [
        {
            "@odata.type": "Microsoft.Dynamics.CRM.PicklistAttributeMetadata",
            "SchemaName": "zenn_Status",
            "DisplayName": label("状態"),
            "RequiredLevel": required("ApplicationRequired"),
            "OptionSet": {"@odata.type": "Microsoft.Dynamics.CRM.OptionSetMetadata", "IsGlobal": False, "OptionSetType": "Picklist", "Options": status_opts},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.DateTimeAttributeMetadata",
            "SchemaName": "zenn_CompletedOn",
            "DisplayName": label("受講日"),
            "RequiredLevel": required("None"),
            "Format": "DateOnly",
            "DateTimeBehavior": {"Value": "DateOnly"},
        },
        {
            "@odata.type": "Microsoft.Dynamics.CRM.MemoAttributeMetadata",
            "SchemaName": "zenn_Note",
            "DisplayName": label("メモ"),
            "RequiredLevel": required("None"),
            "MaxLength": 2000,
            "Format": "TextArea",
        },
    ],
)
ensure_lookup("zenn_enrollment", "zenn_employee", "zenn_employee_enrollment", "zenn_EmployeeId", "社員")
ensure_lookup("zenn_enrollment", "zenn_training", "zenn_training_enrollment", "zenn_TrainingId", "研修")


# --- 3. フォームとビュー ---
CONTROL = {
    "text": "{4273EDBD-AC1D-40d3-9FB2-095C621B552D}",
    "pick": "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}",
    "date": "{5B773807-9FB2-42db-97C3-7A91EFF8ADFF}",
    "memo": "{E0DECE4B-6FC8-4a8f-A065-082708572369}",
    "int": "{C6D124CA-7EDA-4a60-AEA9-7FB8D318B68F}",
    "bool": "{67FAC785-CD58-4f9f-ABB3-4B7DDC6ED5ED}",
    "lookup": "{270BD3DB-D9AF-4782-9025-509E298DEC0A}",
}


def update_main_form(entity, fields):
    rows = "".join(
        f'<row><cell id="{guid()}"><labels><label description="{lab}" languagecode="1041" /></labels>'
        f'<control id="{name}" classid="{CONTROL[k]}" datafieldname="{name}" /></cell></row>'
        for name, lab, k in fields
    )
    formxml = (
        f'<form><tabs><tab verticallayout="true" id="{guid()}" IsUserDefined="1">'
        f'<labels><label description="全般" languagecode="1041" /></labels>'
        f'<columns><column width="100%"><sections><section showlabel="false" showbar="false" IsUserDefined="0" id="{guid()}">'
        f'<labels><label description="全般" languagecode="1041" /></labels>'
        f"<rows>{rows}</rows></section></sections></column></columns></tab></tabs></form>"
    )
    form = wait_for(
        f"メイン フォームを探す {entity}",
        f"systemforms?$select=formid,formxml&$filter=objecttypecode eq '{entity}' and type eq 2",
        lambda r: bool(r.get("value")),
    )["value"][0]
    step(f"フォームを書き換える {entity}", call("PATCH", f"systemforms({form['formid']})", {"formxml": formxml}))
    return form["formid"]


def update_default_view(entity, otc, pk, cols, order_col, order_desc=False):
    views = wait_for(
        f"ビューを探す {entity}",
        f"savedqueries?$select=savedqueryid,layoutxml,isdefault&$filter=returnedtypecode eq '{entity}' and querytype eq 0",
        lambda r: any(v["isdefault"] for v in r.get("value", [])),
    )["value"]
    default_view = [v for v in views if v["isdefault"]][0]
    cells = "".join(f'<cell name="{c}" width="{w}" />' for c, w in cols)
    attrs = f'<attribute name="{pk}" />' + "".join(f'<attribute name="{c}" />' for c, _ in cols)
    layout = f'<grid name="resultset" object="{otc}" jump="{cols[0][0]}" select="1" icon="1" preview="1"><row name="result" id="{pk}">{cells}</row></grid>'
    fetch = (
        f'<fetch version="1.0" mapping="logical"><entity name="{entity}">{attrs}'
        f'<order attribute="{order_col}" descending="{"true" if order_desc else "false"}" />'
        f'<filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter></entity></fetch>'
    )
    step(f"ビューを書き換える {entity}", call("PATCH", f"savedqueries({default_view['savedqueryid']})", {"layoutxml": layout, "fetchxml": fetch}))
    return [v["savedqueryid"] for v in views]


form_emp = update_main_form(
    "zenn_employee",
    [
        ("zenn_name", "氏名", "text"),
        ("zenn_department", "部署", "pick"),
        ("zenn_role", "職種", "text"),
        ("zenn_email", "メール", "text"),
        ("ownerid", "所有者", "lookup"),
    ],
)
form_trn = update_main_form(
    "zenn_training",
    [
        ("zenn_name", "研修名", "text"),
        ("zenn_category", "カテゴリ", "pick"),
        ("zenn_isrequired", "必須", "bool"),
        ("zenn_duedate", "受講期限", "date"),
        ("zenn_durationmin", "所要時間 (分)", "int"),
        ("ownerid", "所有者", "lookup"),
    ],
)
form_enr = update_main_form(
    "zenn_enrollment",
    [
        ("zenn_name", "記録名", "text"),
        ("zenn_employeeid", "社員", "lookup"),
        ("zenn_trainingid", "研修", "lookup"),
        ("zenn_status", "状態", "pick"),
        ("zenn_completedon", "受講日", "date"),
        ("zenn_note", "メモ", "memo"),
        ("ownerid", "所有者", "lookup"),
    ],
)

views_emp = update_default_view("zenn_employee", otc_emp, "zenn_employeeid", [("zenn_name", 180), ("zenn_department", 140), ("zenn_role", 160), ("zenn_email", 240)], "zenn_department")
views_trn = update_default_view("zenn_training", otc_trn, "zenn_trainingid", [("zenn_name", 260), ("zenn_category", 150), ("zenn_isrequired", 90), ("zenn_duedate", 130), ("zenn_durationmin", 110)], "zenn_duedate")
views_enr = update_default_view("zenn_enrollment", otc_enr, "zenn_enrollmentid", [("zenn_name", 260), ("zenn_employeeid", 150), ("zenn_trainingid", 220), ("zenn_status", 110), ("zenn_completedon", 130)], "zenn_completedon", order_desc=True)


# --- 4. サイト マップとモデル駆動型アプリ ---
sitemap_xml = (
    '<SiteMap IntroducedVersion="7.0.0.0">'
    '<Area Id="area_training" ShowGroups="true" IntroducedVersion="7.0.0.0">'
    '<Titles><Title LCID="1041" Title="研修管理" /></Titles>'
    '<Group Id="group_enrollment" IsProfile="false" IntroducedVersion="7.0.0.0">'
    '<Titles><Title LCID="1041" Title="受講状況" /></Titles>'
    '<SubArea Id="subarea_enrollment" Entity="zenn_enrollment" Client="All,Outlook,OutlookLaptopClient,OutlookWorkstationClient,Web" AvailableOffline="true" PassParams="false" Sku="All,OnPremise,Live,SPLA" />'
    "</Group>"
    '<Group Id="group_master" IsProfile="false" IntroducedVersion="7.0.0.0">'
    '<Titles><Title LCID="1041" Title="マスタ" /></Titles>'
    '<SubArea Id="subarea_employee" Entity="zenn_employee" Client="All,Outlook,OutlookLaptopClient,OutlookWorkstationClient,Web" AvailableOffline="true" PassParams="false" Sku="All,OnPremise,Live,SPLA" />'
    '<SubArea Id="subarea_training" Entity="zenn_training" Client="All,Outlook,OutlookLaptopClient,OutlookWorkstationClient,Web" AvailableOffline="true" PassParams="false" Sku="All,OnPremise,Live,SPLA" />'
    "</Group>"
    "</Area></SiteMap>"
)
SITEMAP_QUERY = f"sitemaps?$select=sitemapid&$filter=sitemapnameunique eq '{APP_UNIQUE_NAME}'"
sitemaps = values(SITEMAP_QUERY)
if not sitemaps:
    step("サイト マップを作る", call("POST", "sitemaps", {"sitemapname": "研修受講管理", "sitemapnameunique": APP_UNIQUE_NAME, "sitemapxml": sitemap_xml}, IN_SOLUTION))
    sitemaps = values(SITEMAP_QUERY)
else:
    step("サイト マップを更新する", call("PATCH", f"sitemaps({sitemaps[0]['sitemapid']})", {"sitemapxml": sitemap_xml}))
sitemap_id = sitemaps[0]["sitemapid"]

app_id = find_app()
if not app_id:
    icons = values("webresourceset?$select=webresourceid&$filter=name eq 'msdyn_/Images/AppModule_Default_Icon.png'")
    app = {
        "name": "研修受講管理",
        "uniquename": APP_UNIQUE_NAME,
        "description": "社員ごとの研修受講状況を管理する標準のモデル駆動型アプリ",
        "clienttype": 4,
        "navigationtype": 0,
    }
    if icons:
        app["webresourceid"] = icons[0]["webresourceid"]
    step("アプリを作る", call("POST", "appmodules", app, IN_SOLUTION))
    app_id = find_app()

components = [
    {"@odata.type": "Microsoft.Dynamics.CRM.sitemap", "sitemapid": sitemap_id},
    {"@odata.type": "Microsoft.Dynamics.CRM.systemform", "formid": form_emp},
    {"@odata.type": "Microsoft.Dynamics.CRM.systemform", "formid": form_trn},
    {"@odata.type": "Microsoft.Dynamics.CRM.systemform", "formid": form_enr},
]
for v in views_emp + views_trn + views_enr:
    components.append({"@odata.type": "Microsoft.Dynamics.CRM.savedquery", "savedqueryid": v})
step("アプリに部品を入れる", call("POST", "AddAppComponents", {"AppId": app_id, "Components": components}))

param_xml = (
    "<importexportxml>"
    "<entities><entity>zenn_employee</entity><entity>zenn_training</entity><entity>zenn_enrollment</entity></entities>"
    f"<sitemaps><sitemap>{sitemap_id}</sitemap></sitemaps>"
    f"<appmodules><appmodule>{app_id}</appmodule></appmodules>"
    "</importexportxml>"
)
step("公開する", call("POST", "PublishXml", {"ParameterXml": param_xml}))


# --- 5. サンプル データ ---
employees_seed = [
    ("佐藤 健太", 314150100, "バックエンド", "k.sato@example.com"),
    ("鈴木 美咲", 314150100, "フロントエンド", "m.suzuki@example.com"),
    ("高橋 大輔", 314150100, "SRE", "d.takahashi@example.com"),
    ("田中 陽子", 314150101, "エンタープライズ営業", "y.tanaka@example.com"),
    ("伊藤 翔太", 314150101, "インサイドセールス", "s.ito@example.com"),
    ("渡辺 彩", 314150102, "サポート エンジニア", "a.watanabe@example.com"),
    ("山本 隆", 314150102, "サポート エンジニア", "t.yamamoto@example.com"),
    ("中村 真由", 314150102, "テクニカル リード", "m.nakamura@example.com"),
    ("小林 誠", 314150103, "情報システム", "m.kobayashi@example.com"),
    ("加藤 恵", 314150103, "人事・総務", "m.kato@example.com"),
]

trainings_seed = [
    ("情報セキュリティ基礎", 314150200, True, "2026-11-30", 45),
    ("個人情報保護とプライバシー", 314150201, True, "2026-12-15", 30),
    ("生成 AI 利用ガイドライン", 314150201, True, "2026-12-25", 40),
    ("Power Platform ガバナンス入門", 314150202, True, "2027-01-15", 60),
    ("Azure セキュリティ設計実践", 314150202, False, "2027-01-31", 90),
    ("インシデント初動対応ドリル", 314150203, False, "2027-02-15", 60),
]

emp_map = {x["zenn_name"]: x["zenn_employeeid"] for x in values("zenn_employees?$select=zenn_employeeid,zenn_name")}
for name, dept, role, email in employees_seed:
    if name not in emp_map:
        step(f"社員を追加 {name}", call("POST", "zenn_employees", {"zenn_name": name, "zenn_department": dept, "zenn_role": role, "zenn_email": email}))
emp_map = {x["zenn_name"]: x["zenn_employeeid"] for x in values("zenn_employees?$select=zenn_employeeid,zenn_name")}

trn_map = {x["zenn_name"]: x["zenn_trainingid"] for x in values("zenn_trainings?$select=zenn_trainingid,zenn_name")}
for name, cat, req, due, dur in trainings_seed:
    if name not in trn_map:
        step(
            f"研修を追加 {name}",
            call("POST", "zenn_trainings", {"zenn_name": name, "zenn_category": cat, "zenn_isrequired": req, "zenn_duedate": due, "zenn_durationmin": dur}),
        )
trn_map = {x["zenn_name"]: x["zenn_trainingid"] for x in values("zenn_trainings?$select=zenn_trainingid,zenn_name")}

enrollments_seed = [
    ("佐藤 健太", "情報セキュリティ基礎", 314150302, "2026-11-10", "テスト満点"),
    ("佐藤 健太", "個人情報保護とプライバシー", 314150302, "2026-11-18", ""),
    ("佐藤 健太", "生成 AI 利用ガイドライン", 314150302, "2026-12-01", ""),
    ("佐藤 健太", "Power Platform ガバナンス入門", 314150301, None, "第 2 章まで視聴済み"),
    ("佐藤 健太", "Azure セキュリティ設計実践", 314150302, "2026-11-25", "演習完了"),
    ("鈴木 美咲", "情報セキュリティ基礎", 314150302, "2026-11-12", ""),
    ("鈴木 美咲", "個人情報保護とプライバシー", 314150302, "2026-11-28", ""),
    ("鈴木 美咲", "生成 AI 利用ガイドライン", 314150301, None, "動画視聴中"),
    ("鈴木 美咲", "Power Platform ガバナンス入門", 314150300, None, "来週受講予定"),
    ("高橋 大輔", "情報セキュリティ基礎", 314150301, None, "確認テスト未提出"),
    ("高橋 大輔", "個人情報保護とプライバシー", 314150302, "2026-12-02", ""),
    ("高橋 大輔", "Azure セキュリティ設計実践", 314150302, "2026-11-20", ""),
    ("高橋 大輔", "インシデント初動対応ドリル", 314150302, "2026-12-03", "ロールプレイ参加"),
    ("田中 陽子", "情報セキュリティ基礎", 314150302, "2026-11-15", ""),
    ("田中 陽子", "個人情報保護とプライバシー", 314150302, "2026-11-22", ""),
    ("田中 陽子", "生成 AI 利用ガイドライン", 314150302, "2026-12-04", ""),
    ("田中 陽子", "Power Platform ガバナンス入門", 314150300, None, ""),
    ("伊藤 翔太", "個人情報保護とプライバシー", 314150301, None, "前半完了"),
    ("伊藤 翔太", "生成 AI 利用ガイドライン", 314150300, None, ""),
    ("渡辺 彩", "情報セキュリティ基礎", 314150302, "2026-11-08", ""),
    ("渡辺 彩", "個人情報保護とプライバシー", 314150302, "2026-11-19", ""),
    ("渡辺 彩", "生成 AI 利用ガイドライン", 314150302, "2026-11-29", ""),
    ("渡辺 彩", "Power Platform ガバナンス入門", 314150302, "2026-12-05", ""),
    ("渡辺 彩", "インシデント初動対応ドリル", 314150301, None, "次回枠で参加"),
    ("山本 隆", "情報セキュリティ基礎", 314150302, "2026-11-14", ""),
    ("山本 隆", "個人情報保護とプライバシー", 314150301, None, ""),
    ("山本 隆", "生成 AI 利用ガイドライン", 314150302, "2026-12-01", ""),
    ("山本 隆", "Power Platform ガバナンス入門", 314150302, "2026-12-04", ""),
    ("中村 真由", "情報セキュリティ基礎", 314150302, "2026-11-05", ""),
    ("中村 真由", "個人情報保護とプライバシー", 314150302, "2026-11-11", ""),
    ("中村 真由", "生成 AI 利用ガイドライン", 314150302, "2026-11-24", ""),
    ("中村 真由", "Power Platform ガバナンス入門", 314150302, "2026-12-02", ""),
    ("中村 真由", "Azure セキュリティ設計実践", 314150301, None, ""),
    ("中村 真由", "インシデント初動対応ドリル", 314150302, "2026-11-27", "ファシリテーター"),
    ("小林 誠", "情報セキュリティ基礎", 314150302, "2026-11-03", ""),
    ("小林 誠", "個人情報保護とプライバシー", 314150302, "2026-11-10", ""),
    ("小林 誠", "生成 AI 利用ガイドライン", 314150302, "2026-11-21", ""),
    ("小林 誠", "Power Platform ガバナンス入門", 314150302, "2026-11-30", "管理者視点で確認"),
    ("小林 誠", "Azure セキュリティ設計実践", 314150301, None, ""),
    ("加藤 恵", "情報セキュリティ基礎", 314150302, "2026-11-16", ""),
    ("加藤 恵", "個人情報保護とプライバシー", 314150302, "2026-11-25", ""),
    ("加藤 恵", "生成 AI 利用ガイドライン", 314150301, None, ""),
]

have_pairs = {
    (x["_zenn_employeeid_value"], x["_zenn_trainingid_value"])
    for x in values("zenn_enrollments?$select=zenn_enrollmentid,_zenn_employeeid_value,_zenn_trainingid_value")
}
for emp_name, trn_name, st, comp_on, note in enrollments_seed:
    eid = emp_map[emp_name]
    tid = trn_map[trn_name]
    if (eid, tid) in have_pairs:
        continue
    body = {
        "zenn_name": f"{emp_name} - {trn_name}",
        "zenn_EmployeeId@odata.bind": f"/zenn_employees({eid})",
        "zenn_TrainingId@odata.bind": f"/zenn_trainings({tid})",
        "zenn_status": st,
    }
    if comp_on:
        body["zenn_completedon"] = comp_on
    if note:
        body["zenn_note"] = note
    step(f"受講記録を追加 {emp_name} x {trn_name}", call("POST", "zenn_enrollments", body))

print(f"\nモデル駆動型アプリの URL: {BASE}/main.aspx?appid={app_id}")
