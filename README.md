# SHENG JIA MUSIC LAB · V4.0 (Open Music AI + PWA Studio)

面向原創音樂製作、合規發行自查、90 天分潤實驗追蹤與 **SHENG JIA AUTO LAB** 影音配樂連動的本機優先 PWA 工作台。


## V4.0 本機 AI 引擎安裝

V4.0 **不使用原本的固定和弦或程序化合成替代 AI**。開放式創作會向 ACE-Step 1.5 REST API 送出實際生成任務，輪詢任務結果，取得 WAV 音檔。未啟動引擎時不會產生音樂。原曲庫、發行、QC、提示詞工具及舊合成器保留。

### 1. 電腦啟動 ACE-Step
依照官方 [安裝與硬體指引](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/INSTALL.md) 選擇 Windows、macOS 或 Linux 安裝方式。一般安裝流程（需要 Git、uv，及相容的 Python/硬體；AMD、Apple Silicon 請依官方專用步驟）：

```bash
git clone https://github.com/ACE-Music/ACE-Step-1.5.git
cd ACE-Step-1.5
uv sync
uv run acestep-api
```

預設 API 在 127.0.0.1:8001。首次模型下載及生成時間依網路、模型、GPU/記憶體而異。AI 自動歌詞與模型音樂規劃需要已載入 5Hz 語言模型；若硬體不足，先取消進階設定的音樂規劃，使用純音樂或自訂歌詞測試。官方 API 規格：[API.md](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/API.md)。

### 2. 同一台電腦啟動 MUSIC LAB
另一個終端機（Node.js 22+）：

```bash
git clone https://github.com/ivy168320873/sheng-jia-music-lab.git
cd sheng-jia-music-lab
npm ci
npm run build
npm run studio
```

開啟 **http://127.0.0.1:8787**，在「創作 → 生成引擎設定 → 測試連線」確認模型狀態，再填寫自由描述開始生成。預設同源橋接 /ace 不需要 CORS；若 ACE-Step 啟用了金鑰，可設定本機環境變數 `ACESTEP_API_KEY` 或在頁面輸入。橋接只綁定本機 127.0.0.1，勿直接公開至網際網路。服務重啟後舊任務可能無法重新下載；先收錄曲庫或下載 WAV。可用 `ACESTEP_API_PORT` 改變引擎連接埠。

### 3. 使用原本 GitHub Pages 網站
在「生成引擎設定」輸入你有權存取的 ACE-Step 1.5 HTTPS API 網址（需要該來源允許 GitHub Pages 的 CORS、有效 TLS，並設置認證及流量限制）。請勿直接將未防護的 ACE-Step 公開，也不要將付費服務金鑰寫進 repo。金鑰只存在本次頁面記憶體；不自動購買 API 或租用 GPU。GitHub Pages 本身沒有 GPU 模型運算；iPhone 的 localhost 不是電腦。若要手機跨裝置生成，需要額外配置私人可連線的 HTTPS 運算後端。**本機工作台與 GitHub Pages 為不同瀏覽器來源，曲庫與媒體不會自動同步**；可匯出 JSON 備份及個別音檔。

### 4. 創作操作
自然語言描述不限音樂類型；調性、BPM、拍號、種子預設不指定。支援純音樂、自訂歌詞、AI 構思歌詞，1 或 2 首、10–600 秒（實際長度和批次能力依模型/硬體而定）。停止等待只中斷前端，不保證取消伺服器任務；可繼續查詢。音質檢測不等同於原創性或授權保證，商用與獨立發行前須確認模型、素材、發行商及平台條款。開源模型可免逐首 API 費，仍可能產生設備、電費或主機成本。

## V3.1 編曲變化升級

原本 V3.0 是短旋律動機與四小節和弦的循環。V3.1 預設「進展式」，以段落比重、8 小節樂句、A/B 主題、不同和聲路線、第二旋律、鍵盤與琶音、鼓組變化、過門和收束終止式建立完整曲目；每個種子可重現，改種子可變化。電影感模式強化後段層次、力度與琶音；經典循環模式保留 V3.0 音樂合成程式與舊種子相容性。本機曲庫舊音檔不會自動替換。既有配方未記錄模式時，重製預設進展式，要重現 V3.0 請選經典循環。

建議在 2:30–3:00、勾選 Intro / Theme A / Build / Variation / Bridge / Climax / Outro 進行比較。15–30 秒試聽受段落壓縮影響，難以判斷完整歌曲變化。可在作品製作區選擇編曲模式。模式資訊保存至相容的曲庫配方。仍為程序化合成，不是生成式 AI 作曲、沒有真實樂器錄音；統計測試只確認編曲事件差異和有效音訊，是否好聽仍需人工聆聽。

## V3.0 整合版

原有 GitHub Pages 網址、PWA、自訂曲風、曲庫、提示詞、QC、發行、推廣與收益全部保留。V3.0 沿用 V2.0 的 localStorage schema 與 IndexedDB 資料庫，新增可選存的本機音樂配方；舊 JSON 可直接還原。部署前仍建議匯出備份，JSON 不包含大型音檔、封面或影片。

**本機製作流程**：創作 → 產生多平台創作企劃 → 加入作品曲庫並開始製作 → 選擇配器、時長、種子 → 生成原創音檔 → 試聽 → 採用音檔（自動儲存 IndexedDB 並執行 QC），或下載 WAV。可以先試 15/30 秒，再生成完整 3 分鐘曲目。自訂曲風與自然語言心情仍供外部 Noiz/Suno/Udio 提示詞，本機不理解自然語言，使用四種程序化合成配器、BPM、結構及種子。

- 生成 44.1 kHz/16-bit/stereo PCM WAV（數學振盪器、和弦/節奏/旋律、無外部取樣）；不是生成式 AI 作曲、也不代表錄音室品質。
- 本機 Canvas 產生 3000×3000 PNG 抽象封面，可下載，或採用並儲存/檢查。
- 用新生成音訊或已存曲目音訊製作 1280×720 / 720×1280 影片（15/30 秒或完整音樂），需瀏覽器支援 MediaRecorder、Web Audio、Canvas 錄製，輸出 MP4 或 WebM 視瀏覽器而定。實時錄製請保持當頁開啟；可取消，失敗時使用 WAV + PNG 至外部剪輯。
- 採用新音檔或封面前會提醒是否取代舊媒體；已發行作品禁止在本機生產面板中覆蓋音檔或封面。採用新音檔時保留之前的權利憑證於製作筆記、重置發行自查，需重新核對真實權利。
- 原有發行仍需手動送審，不保證上架或收益。不新增 API 費用、不上傳使用者曲目。
- PWA 快取更新，預先快取本版打包的 JS/CSS；媒體仍留在同一裝置的 IndexedDB。首次部署、瀏覽器快取、手機 MediaRecorder 輸出仍須實機驗收。
- 自動化測試：原有 9 項 + 本機合成與相容性 8 項，包含四曲風 15 秒 WAV、完整 180 秒 WAV、種子重現／變化、欄位遷移與輸入邊界。TypeScript/Vite build 通過。

## V2.0 升級重點

1. **模組化 Vite + TypeScript PWA 架構**
   - 支援安裝至手機（iOS / Android 主畫面）與桌面（Chrome / Edge），內建 Service Worker 離線快取。
   - **自動向下相容 V1.0**：首次開啟會自動偵測並升級 `localStorage` 中的 `sheng-jia-music-lab-v1` 資料，也支援直接還原 V1.0 匯出的 JSON 備份檔。
2. **本機音檔試聽、自動音質 QC 與封面規格檢測（IndexedDB）**
   - 在曲庫「工作室」掛載 WAV / MP3 / FLAC 音檔，使用 Web Audio API 自動分析：**曲長（30 秒有效串流門檻）、取樣率、Peak dBFS 削波偵測、估算 LUFS 響度、開頭／結尾靜音秒數**，並生成互動式波形拖曳播放器。
   - 上傳專輯封面自動檢查 **1:1 正方形比例**與 **3000×3000 px** 串流高解析規範，同步渲染至曲庫縮圖。
   - 檔案存放於本機 IndexedDB，不上傳至外部伺服器。
3. **進階創作企劃引擎**
   - 除內建 4 種原創曲風外，支援**自訂曲風模板 CRUD**（BPM、樂器、氛圍、自動曲名池）。
   - **段落結構編排器**：自由切換 `Intro / Theme A / Build / Variation / Bridge / Climax / Outro`。
   - **多平台提示詞同步產出**：一次產生 **Noiz / 通用**、**Suno（Style + 段落標記）**、**Udio** 與 **1:1 封面** 提示詞，並支援每首曲目的 **A/B 版本（Takes）評分與採用版標記**。
4. **發行專案與發行商 Metadata 清單**
   - 支援建立 **Single / EP / Album 發行專案**（UPC、發行商、目標日），單曲可填寫 **ISRC、主要藝名、作曲、製作人、AI 使用揭露**。
   - 一鍵匯出 **發行商送審清單 (`.md`)** 與完整 **曲庫 `.csv`**。
5. **數據儀表板與 90 天實驗追蹤**
   - 90 天倒數計時器與三階段狀態高亮（可調整實驗起始日與目標首數）。
   - **Spotify 單曲 1,000 次／12 個月分潤門檻進度條**與每月播放量快照紀錄。
   - **收益與成本視覺化**：每月收支與淨利 SVG 趨勢圖、支出分類佔比、**損益平衡播放量**與目標淨利試算。
   - 曲庫支援關鍵字搜尋（曲名 / 筆記 / ISRC / 提示詞）、曲風／狀態篩選與多維度排序。
6. **SHENG JIA AUTO LAB 影音連動與推廣排程**
   - 管理 YouTube 長片配樂、YouTube Shorts、IG Reels、TikTok、Spotify Canvas 曝光排程。
   - 一鍵複製影片資訊欄配樂標註（Track / Artist / Streaming Link），並維持音樂品牌獨立守則（不暗示 Lexus 官方合作）。

## 開發與啟動指令

```bash
# 安裝套件
npm install

# 本機開發伺服器（手機同網域可開啟測試 PWA）
npm run dev

# 執行單元測試（Vitest）
npm test

# 建置正式版（輸出至 dist/，可部署至任意靜態空間）
npm run build
npm run preview
```

## 備份與資料說明

- 文字、企劃、自查與帳本資料存於瀏覽器 `localStorage`（`sheng-jia-music-lab-v2`）；音檔與封面圖檔存於 `IndexedDB`（`sheng-jia-music-lab-media`）。
- JSON 備份檔僅包含文字、Metadata、QC 分析結果與帳本數據（不含大型音訊二進位檔），建議定期匯出 JSON 備份，原音檔與封面請另存本機或雲端硬碟。
- 所有授權自查、音質／封面檢測與收益試算均為輔助參考，實際送審與分潤依各發行商與串流平台最新政策為準。
