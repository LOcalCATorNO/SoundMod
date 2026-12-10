# SoundMod 0.6.1

## Установка
Распакуй архив. В Chrome/Edge открой chrome://extensions, отключи старую сборку, включи режим разработчика, нажми «Загрузить распакованное расширение» и выбери SoundMod. Обнови SoundCloud. В demo.html — имитация воспроизведения без аудио.

## Слова и текст
- Поиск Karalyr, LRCLIB, Lyrics.ovh. Karalyr может возвращать Enhanced LRC с отметками слов; остальные результаты могут содержать только строки либо обычный текст. Источники получают название, исполнителя и, при наличии, длительность. Нет массового обхода 120 сайтов.
- Пословная подсветка при наличии таймкодов. Для обычных LRC сохраняется приблизительная подсветка строки; это не точная синхронизация слов.
- В панели текста нажми «Синхр.», вставь текст, нажми «Начать», запусти трек и отмечай начало каждого слова кнопкой или пробелом вне поля ввода. Сохранение привязано к треку. Кнопка ↓ экспортирует LRC, LRC импортирует файл. В меню поиска можно удалить сохранённую версию и снова загрузить текст из источников.
- Последняя версия сохраняет настройки старой установки. На новой установке экспериментальный фильтр рекламы включён по умолчанию. При проблемах отключи его в меню расширения и обнови вкладку. Фильтр блокирует известные рекламные запросы и пытается приглушить медиа при явном рекламном статусе в штатном плеере. Не проверен на живой рекламе; не гарантирует удаление или сокращение рекламы. Приглушение не пропускает рекламу. Платные треки не разблокируются.

## Локальное распознавание вокала (Windows)
1. Установи Python 3.11 или 3.12 с python.org.
2. Перетащи свой аудиофайл на tools/recognize.bat. Первый запуск создаёт окружение, устанавливает faster-whisper и скачивает модель small (сотни МБ). Далее обработка происходит локально; аудио не отправляется на сервер.
3. Импортируй полученный .lrc из папки аудиофайла через кнопку LRC.
Ручной запуск: `python tools/transcribe.py song.mp3 --language ru --model small`. Для поддерживаемой NVIDIA CUDA-среды можно использовать `--device cuda`. Распознавание вокала может ошибаться, особенно на музыке с сильным инструменталом. Это не автоматическое распознавание потока SoundCloud.

## Проверки
15 Node.js assertions (обычный и Enhanced LRC, время, ранжирование, прогресс, round trip). Chromium fixture: пословный рендер, воспроизведение в демо, ручная синхронизация и сохранение в демо. Python: синтаксис и формат экспорта на тестовых сегментах. Не проверены реальные сетевые ответы API, Whisper inference, установка на Windows, реклама и воспроизведение на живом SoundCloud. SVG-стекло и анимации из 0.3 сохранены; это браузерная имитация Liquid Glass. Клип — прежний поиск iTunes и ссылка YouTube.

## 0.5.0 — русский поиск
Разбор «Исполнитель — Название» для перезаливов, запросы только по названию, нормализация ё/е, pesni.ru (публичный API; формат реального ответа не проверен), вставка текста и LRC без файла. При заметно отличающейся длительности таймкоды не используются автоматически. Нет гарантии покрытия всех песен.

## 0.6.0 — Genius
Genius теперь ищется автоматически параллельно с источниками текста. Результаты Genius открывают страницу песни; нажми «SoundMod · Перенести текст» на открывшейся странице. Расширение переносит видимый текст (либо выделение) в локальное хранилище для исходного трека. Полный текст не выдаётся официальным поисковым API Genius. Неофициальный поисковый endpoint может перестать работать; внешняя ссылка поиска и ручная вставка остаются. Импортируй текст только при наличии соответствующего права; не предназначено для массового сбора/распространения. Genius не даёт таймкоды — используй редактор синхронизации или LRC. 10 проверок Genius на имитации ответов и передачи между вкладками; живой сайт не проверен.

## 0.6.1 — точное совпадение
Автовыбор требует совпадения полного названия и исполнителя; номера версий, ремиксы и длительность учитываются. Похожие результаты доступны для ручного выбора, но не выводятся автоматически. Источник отображается над текстом.

## 0.7.0 — управление очередью и реальные источники текста

- Shuffle and repeat are forwarded to native SoundCloud controls; their states are read back from native classes/ARIA. Repeat states: off, queue, track. If the website changes its controls, unavailable buttons are disabled rather than simulated. Queue opens native Next Up; use «Вернуться в SoundMod» to restore the custom dock.
- Genius: exact artist/title search, then ordinary HTTPS fetch of the public song page, and inert HTML extraction of its lyric containers. If the page returns an error or blocks access, the manual Genius import remains available. No login, CAPTCHA or access-control bypass.
- LRCMux: direct `/get` with LRC response (https://api.lrcmux.dev). LyricsPlus: `/v2/lyrics/get` with two public mirrors, converting milliseconds and syllable data to enhanced LRC. If identity metadata is absent, the result must be confirmed instead of being silently assigned to the track. A duration mismatch disables its timestamps. Existing LRCLIB, Karalyr, pesni.ru and Lyrics.ovh remain.
- Privacy: search sends the artist/title and approximate duration to lyrics providers. No SoundCloud account tokens are sent.
- Validation: Node tests use synthetic responses. Browser tests use a synthetic native SoundCloud DOM, with mocked responses and real Chrome-style clicks; live SoundCloud and provider access could not be verified because the environment blocks external DNS/browser navigation. No claim of 120 sources, full catalog coverage, or production readiness.
- Install: extract the ZIP into a new directory and choose the directory containing manifest.json directly in chrome://extensions. Disable the previous installation. New external host permissions are required for LRCMux/LyricsPlus.

## 0.14.0
- Shuffle waits for the native queue to load (bounded 16 attempts, then uses native shuffle), then restores its original scroll and visibility. This cannot guarantee every track of a huge collection is loaded; no new playback engine.
- Reject mismatched sequel/version suffixes and obvious malformed text. LiriQo query-level metadata is not treated as independent proof: require corroborating lyric content for results without individual track metadata. If substantial exact candidates disagree without corroboration, show no result instead of a wrong song. This may reduce coverage.
- Smooth LRC line transitions and visual fill proportional to time between line starts. This is approximate, not measured word alignment. Native per-word timing is unchanged.
- Unit tests and Chromium fixture tests, no live SoundCloud session or actual lyric provider response validation.

### 0.14.1
Удалена верхняя панель с названием и текстовой навигацией. Режимы и служебные действия остались отдельными SVG-кнопками, закрытие — стрелка справа или Esc.

## 0.15.0 — GitHub Pages migration
This is the existing 0.14.x project, not a rewrite. `index.html` uses the same player, core, wave and stylesheet as the extension. `demo.html` remains an offline UI preview. Install the folder containing `manifest.json` once, disable the old extension, then open a SoundCloud tab and start a track. Open the GitHub Pages site at `https://localcatorno.github.io/SoundMod/`. Keep the SoundCloud tab open. Pages updates require only a page refresh; changes to the native bridge or background providers still require an extension update. No API credentials or session tokens are exported. The bridge handles fixed playback and lyric requests, using the existing native player and local storage. Account login stays on SoundCloud. Live browser integration and network providers require real-site verification.

Pages configuration: Settings → Pages → Deploy from a branch → main → / (root) → Save.

## 0.17 — SoundMod Studio / Audio Lab
Cloud UI обновляется через F5 на SoundCloud. Для новых команд библиотеки и настоящего EQ нужен Bridge 0.17; включение захвата — кнопка Audio Lab в popup расширения. Спектр и звук обрабатываются на ПК, без отправки аудио. Визуализация не подменяет отсутствующий сигнал синтетическим. Плейлисты и очередь читаются только из доступных элементов текущей страницы, а поиск каталога использует штатный SoundCloud. Облачный ИИ без серверных ключей не подключён.

0.17.1: duration-aware lyric prefetch, real cover pulse, local reverb and supported media-element speed controls. Reverb and speed require the updated Bridge.

## 0.18 — Minimal player
Cloud UI: cover, synchronized lyrics, original Liquid Glass dock and collapse. No sidebars. Existing Bridge 0.17 can display the new interface after reload. Optional Bridge 0.18 adds silent queue snapshots that restore native queue visibility and scroll; prefetch uses actual queue when available and otherwise tracks exposed on the page. Audio Lab engine remains bundled, but its menu is intentionally absent from the minimal player. Cache candidates retain version and duration checks, retry failed sources and preserve the current track on transient connection errors.

## 0.19 — Timing recovery
Cloud selects word-level timing over line/plain candidates with strong identity and checks durations. Weak caches expire and search retries. Bridge 0.19 adds exact LRCLIB lookup and continuous bounded 6s local capture. Local recognition still requires user-enabled capture and the token-protected localhost Faster Whisper worker. It cannot provide future audio timestamps before listening. Observed full phrases can refine known line timing; unmatched words/lines are never assigned invented timestamps. Minimal player unchanged.

0.19.3: reconcile actual offscreen stream state, reuse the existing SoundMod audio stream for recognition, release stale offscreen documents, serialize capture controls. Other extensions' captures cannot be forcibly stopped.
