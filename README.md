# code-apps-training-matrix

Dataverse の同じ 3 つのテーブル (社員・研修・受講記録) に対して、標準のモデル駆動型アプリと Power Apps Code Apps の 2 次元マトリクス画面を並べて動かすサンプルです。

| モデル駆動型アプリ (標準のビュー) | Power Apps Code Apps (2 次元マトリクス) |
|---|---|
| ![標準のモデル駆動型アプリで受講記録の一覧を開いた画面](docs/before.png) | ![Power Apps Code Apps で社員と研修を 2 次元マトリクスに表示した画面](docs/after.png) |

どちらも同じ Dataverse テーブル (`zenn_employee`、`zenn_training`、`zenn_enrollment`) を読み書きします。Code Apps 側から未登録マスをクリックして受講記録を作成すると、モデル駆動型アプリの一覧にもそのまま反映されます。

## ファイル

| パス | 内容 |
|---|---|
| `scripts/api.py` | Dataverse Web API を呼ぶためのヘルパー (環境変数 `DATAVERSE_URL` を使用) |
| `scripts/setup.py` | 発行者、ソリューション、3 テーブル、フォーム、ビュー、モデル駆動型アプリ、サンプル データを作成 |
| `app/src/components/MatrixView.tsx` | 社員 × 研修の 2 次元マトリクス画面 (絞り込み、進捗サマリー) |
| `app/src/components/EnrollmentDrawer.tsx` | セルから開く受講記録の作成・更新・削除ドロワー |
| `app/src/components/CourseSummaryView.tsx` | 研修コース別の進捗・未完了メンバー一覧・研修の追加フォーム |
| `app/src/components/EmployeeSummaryView.tsx` | 社員別の受講一覧と履歴 |
| `app/src/services/trainingRepository.ts` | 自動生成される Dataverse サービス (`src/generated/`) のラッパー |

## 試し方

必要なもの：

- Dataverse のある Power Platform 環境 (基本言語が日本語のもの。Power Platform 管理センターで「コード アプリを有効にする」をオンにしておく)
- Python 3 と [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) (Dataverse テーブルとモデル駆動型アプリのセットアップ用)
- Node.js 22 以上 (Code Apps のビルドと公開用)

### 1. Dataverse テーブルと標準のモデル駆動型アプリを作る

```bash
az login
export DATAVERSE_URL=https://<環境の名前>.crm7.dynamics.com

python scripts/setup.py
```

PowerShell では、`export` の行を `$env:DATAVERSE_URL = "https://<環境の名前>.crm7.dynamics.com"` に置き換えます。複数サブスクリプションがある場合は、必要に応じて `AZ_SUBSCRIPTION` を指定します。

最後に表示される URL を開くと、標準のモデル駆動型アプリ「研修受講管理」が表示されます。

### 2. Code Apps を環境へつないで公開する

`app/` ディレクトリで依存関係を入れ、Power Apps CLI (`pa`) で自分の環境と 3 テーブルにひも付けてから公開します。

```bash
cd app
npm install

npx --no-install pa app init -n "研修受講マトリクス" -e <環境 ID>
npx --no-install pa app add data-source --connector dataverse --table zenn_employee --non-interactive
npx --no-install pa app add data-source --connector dataverse --table zenn_training --non-interactive
npx --no-install pa app add data-source --connector dataverse --table zenn_enrollment --non-interactive

npm run build
npx --no-install pa app push
```

`pa app add data-source` により `app/src/generated/` に TypeScript の型定義とサービスが生成されます。`pa app push` の最後に表示される URL を開くと、「研修受講マトリクス」が動きます。

## 片付け方

- Power Apps で「研修受講マトリクス」(Code Apps) を削除します。
- モデル駆動型アプリ「研修受講管理」、テーブル (`zenn_enrollment` → `zenn_employee` / `zenn_training`)、ソリューション `ZennTrainingMatrix` を削除します。
