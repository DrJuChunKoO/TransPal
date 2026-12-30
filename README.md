# TransPal

立法委員葛如鈞（寶博士）的對話逐字稿網站：[transpal.juchunko.com](https://transpal.juchunko.com)

## 功能

- 搜尋所有逐字稿，並直接跳到符合的段落
- 用波形顯示誰在什麼時候發言，點一下就能跳到那一段
- 有錄音的場次可以邊聽邊看，播放時會標示目前的句子
- 用 AI 助手詢問目前這份逐字稿的內容
- 支援深色模式與 RSS

## 修正逐字稿

發現錯字或講者標錯時，請照[逐字稿修改教學](https://transpal.juchunko.com/edit-guide)操作。只需要瀏覽器和 GitHub 帳號。

## 本機開發

需要 Node.js 22 以上和 pnpm。

```bash
git clone https://github.com/DrJuChunKoO/TransPal.git
cd TransPal
pnpm install
pnpm run generate-data
pnpm run dev
```

`generate-data` 會產生搜尋用的 `public/search-data.json`。這個檔案不在 git 裡，新增或修改逐字稿後要重新產生。

| 指令                      | 用途                                                |
| ------------------------- | --------------------------------------------------- |
| `pnpm run dev`            | 啟動開發伺服器                                      |
| `pnpm run check`          | 檢查型別                                            |
| `pnpm run test`           | 執行測試                                            |
| `pnpm run build`          | 產生搜尋資料，並把網站建構到 `dist/`                |
| `pnpm run preview`        | 預覽建構結果，不含 AI 助手                          |
| `pnpm run preview:worker` | 用 Cloudflare Worker 預覽建構結果，含 AI 助手       |
| `pnpm run generate-cues`  | 重新產生播放時間軸，需要 `ffprobe` 和本機的錄音資料 |
| `pnpm run deploy`         | 把 `dist/` 部署到正式站                             |

### AI 助手

AI 助手透過 OpenRouter 運作。要在本機使用，請在專案根目錄建立 `.dev.vars`：

```text
OPENROUTER_API_KEY=你的金鑰
```

接著執行 `pnpm run build` 和 `pnpm run preview:worker`。助手讀取的是 GitHub 上 `main` 分支的逐字稿，所以看不到本機尚未推送的修改。

## 新增逐字稿

在 `public/speeches/` 新增 JSON 檔，檔名格式為 `YYYY-MM-DD-description.json`。檔名就是網址，只能使用英文字母、數字、`-`、`_` 和 `.`。

```json
{
  "version": "1.0",
  "info": {
    "name": "會議名稱",
    "date": "2025-01-16",
    "description": "會議描述"
  },
  "content": [
    {
      "id": "a1b2c3",
      "speaker": "葛如鈞委員",
      "text": "發言內容",
      "type": "speech"
    }
  ]
}
```

- `id` 在同一份檔案裡不能重複，發布後也不要更改，因為分享連結和播放時間軸都會用到。
- `type` 可以是 `speech`（發言）、`divider`（分隔標題）、`event`（事件）或 `markdown`。
- 頁面預設會提醒讀者內容由 AI 轉錄。如果文字來自立法院公報等其他來源，請在 `info` 加上 `"aiTranscribed": false`。
- 講者頭像放在 `public/avatars/`，檔名要和 `speaker` 完全相同，例如 `葛如鈞委員.jpg`。

人名和專有名詞的正確寫法請查[詞彙表](docs/transcript-glossary.md)，轉錄錄音時可以使用[語音辨識提示詞](docs/asr-context.md)。

## 部署

網站部署在 Cloudflare Workers，設定在 [wrangler.jsonc](wrangler.jsonc)。

第一次部署前，先設定 AI 助手的金鑰：

```bash
pnpm exec wrangler secret put OPENROUTER_API_KEY
```

之後每次部署：

```bash
pnpm run build
pnpm run deploy
```

## 專案結構

| 路徑                   | 內容                                  |
| ---------------------- | ------------------------------------- |
| `public/speeches/`     | 逐字稿                                |
| `public/avatars/`      | 講者頭像                              |
| `src/pages/`           | 頁面                                  |
| `src/components/`      | Astro 與 React 元件                   |
| `src/data/recordings/` | 錄音來源與播放時間軸，由腳本產生      |
| `src/worker/`          | Cloudflare Worker，提供 AI 助手的 API |
| `scripts/`             | 產生搜尋資料與播放時間軸的腳本        |
| `docs/`                | 詞彙表與語音辨識提示詞                |

程式碼慣例與設計規範寫在 [AGENTS.md](AGENTS.md)。

## 授權

程式碼採用 [MIT 授權](https://github.com/DrJuChunKoO/TransPal/blob/legacy/LICENSE)。
