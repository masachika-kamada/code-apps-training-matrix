# Dataverse Web API を呼ぶための小さな道具
# 環境の URL は環境変数 DATAVERSE_URL から読む (例：https://contoso.crm7.dynamics.com)
# アクセス トークンは Azure CLI (az login 済み) から取る
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = os.environ.get("DATAVERSE_URL", "").rstrip("/")
if not BASE:
    sys.exit("環境変数 DATAVERSE_URL に、環境の URL (https://<環境の名前>.crm7.dynamics.com など) を入れてください。")

SUBSCRIPTION = os.environ.get("AZ_SUBSCRIPTION", "").strip()

PUBLISHER_PREFIX = "zenn"
SOLUTION = "ZennTrainingMatrix"
APP_UNIQUE_NAME = "zenn_TrainingManagement"

_token = None


def token():
    global _token
    if not _token:
        sub_arg = f"--subscription {SUBSCRIPTION} " if SUBSCRIPTION else ""
        cmd = f"az account get-access-token {sub_arg}--resource {BASE} --query accessToken -o tsv"
        result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
        _token = result.stdout.strip()
        if not _token:
            sys.exit("アクセス トークンを取れませんでした。az login を済ませてください。\n" + result.stderr)
    return _token


def call(method, path, body=None, headers=None):
    """Web API を呼び、(HTTP の状態コード, 応答) を返す。失敗したときの応答はエラーの文字列。"""
    url = BASE + "/api/data/v9.2/" + urllib.parse.quote(path, safe="/?=&$(),'*@:;-_.~")
    h = {
        "Authorization": "Bearer " + token(),
        "Accept": "application/json",
        "OData-MaxVersion": "4.0",
        "OData-Version": "4.0",
        "Content-Type": "application/json; charset=utf-8",
    }
    h.update(headers or {})
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, method=method, headers=h, data=data)
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            text = res.read().decode("utf-8")
            return res.status, (json.loads(text) if text else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8")[:1500]


def step(label, result):
    """結果を 1 行で表示し、失敗していたら止める。"""
    status, response = result
    print(f"{label}: {status}", flush=True)
    if status >= 300:
        sys.exit(str(response))
    return response


def find_app():
    """公開前のものも含めて、研修受講管理アプリの ID を返す。なければ None。"""
    status, response = call("GET", "appmodules/Microsoft.Dynamics.CRM.RetrieveUnpublishedMultiple()?$select=appmoduleid,uniquename")
    if status >= 300:
        sys.exit(str(response))
    found = [a for a in response["value"] if a["uniquename"] == APP_UNIQUE_NAME]
    return found[0]["appmoduleid"] if found else None
