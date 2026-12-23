# SHENG JIA MUSIC LAB · V3.0 (Local Production + PWA Studio)

面向原創音樂製作、合規發行自查、90 天分潤實驗追蹤與 **SHENG JIA AUTO LAB** 影音配樂連動的本機優先 PWA 工作台。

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
