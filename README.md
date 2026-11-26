# Katakana Reading MVP

A browser-based MVP for running a Japanese word reading experiment. Participants read displayed words aloud, answer what they know about each word's meaning or provide an example sentence by voice, and respond to 1-5 post-trial questions. The app records audio locally in the browser and exports the collected results as downloadable files.

## What This App Does

This project supports a simple experiment flow:

1. Enter a participant `Subject ID`.
2. Allow microphone access and optionally choose an input device.
3. Confirm consent for experiment participation and audio recording.
4. Read the experiment instructions.
5. Confirm that the participant understands the instructions before practice, with an option to review them again.
6. Complete 3 practice trials using the same flow as the main trials.
7. Confirm that the participant is ready for the main trials, with an option to repeat the final practice trial.
8. Complete the main trials in randomized order. After each reading recording, pause analysis starts in the background.
9. After all main trials, replay each reading recording and confirm or reject every detected pause candidate. Select a reason for each confirmed pause and optionally add a note.
10. Complete a final background questionnaire about Japanese and English language experience.
11. Download the results JSON, CSV files, and all recorded audio files.

Each trial contains:

- A standby screen that confirms hand placement and starts the countdown with `Space`.
- A 3-second countdown.
- A displayed stimulus word.
- A reading-aloud recording, stopped by pressing `Space`.
- A meaning/example-sentence recording for the same word, started automatically and stopped by pressing `Space`.
- One-at-a-time 1-5 Likert questions:
  - Familiarity
  - Confidence in meaning understanding
  - Listening frequency
  - Speaking frequency
  - Reading frequency on paper
  - Handwriting frequency
  - Reading frequency on screens
  - Digital input frequency

The final background questionnaire records:

- Whether Japanese is the participant's native language
- Japanese learning period when Japanese is not the native language
- Japanese proficiency tests such as JLPT or J.TEST when Japanese is not the native language
- English proficiency tests such as TOEIC, TOEFL, IELTS, or Eiken
- Other languages the participant can use, selected from common options with an additional "other" field

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Browser `MediaRecorder` API
- Local Python API with Silero VAD for pause candidates

The browser sends main-trial reading audio to a local API for pause detection. The API processes audio in memory and does not save it; recordings and participant answers remain in browser memory until exported. No cause is inferred automatically.

## Getting Started

Install dependencies:

```bash
npm install
```

In a second terminal, set up and start the local pause API (Python 3.12 recommended):

```bash
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r server/requirements.txt
python server/api.py
```

Start the development server in the first terminal:

```bash
npm run dev
```

The frontend proxies `/api/analyze` to `127.0.0.1:8765`. Keep both processes running during an experiment. A production host also needs to route this endpoint to the Python API.

Build for production:

```bash
npm run build
```

Preview a production build:

```bash
npm run preview
```

## Browser Requirements

Use a modern browser that supports:

- `navigator.mediaDevices.getUserMedia`
- `MediaRecorder`
- WebM audio recording

Chrome or Edge are recommended for the most predictable recording behavior. The app must be served from `localhost` or a secure HTTPS origin for microphone access to work.

## Output Files

At the end of the experiment, the app can download all data as a single ZIP file:

```text
<subjectId>_<YYYYMMDD_HHMMSS>_experiment_data.zip
```

The ZIP contains:

- `<subjectId>_results.json`
- `<subjectId>_trials.csv`
- `<subjectId>_background_survey.csv`
- `<subjectId>_pauses.csv`
- `audio/` folder with all reading recordings and meaning/example-sentence recordings

Separate JSON-only, CSV-only, and audio-only downloads are also available as backup actions.

### Results JSON

The downloaded JSON file is named:

```text
<subjectId>_results.json
```

It contains:

- Participant metadata
- Browser user agent
- Practice and main stimulus order
- Trial-level stimulus information
- Reading response time
- Meaning-response recording time
- Audio file names
- Likert survey responses
- Pause candidates, participant decisions, reasons, notes, and detection settings for each main trial

The audio blobs themselves are not embedded in the JSON.

### Trial CSV

The CSV file is named:

```text
<subjectId>_trials.csv
```

It contains one row per completed trial, including the stimulus, script label (`hiragana`, `katakana`, or `mixed`), practice type (`normal` or `none`), response times, survey scores, pause-review status and counts, and audio file names.

### Pause CSV

`<subjectId>_pauses.csv` contains one row per detected main-trial pause candidate, including its position, duration, participant confirmation, selected reason, note, detector version, and thresholds. The trial CSV and JSON distinguish recordings with no candidates from failed analyses. Only gaps between detected speech segments of at least 250 ms are candidates; leading and trailing silence is excluded. The demo's Silero threshold of 0.35 is used. These are candidate intervals, not word or mora alignment, and should be checked against manually annotated recordings before research use.

### Audio Files

Inside the ZIP, each completed trial has one reading recording and one meaning/example-sentence recording:

```text
practice_001_reading.webm
practice_001_meaning.webm
trial_001_reading.webm
trial_001_meaning.webm
```

The exact MIME type is selected from browser-supported WebM options.

## Stimuli

Stimuli are defined in `src/experiment/stimuli.ts`.

- Practice stimuli: 3 items
- Main stimuli: defined in `MAIN_STIMULI`
- Main stimuli are shuffled once when the app loads
- Practice stimuli keep their defined order

## Project Structure

```text
.
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── App.tsx             # Experiment flow, recording, and export actions
│   ├── components/
│   │   ├── Forms.tsx       # Trial and background questionnaires
│   │   ├── PauseReviewForm.tsx # Main-round pause review
│   │   └── Ui.tsx          # Shared interface components
│   ├── experiment/
│   │   ├── files.ts        # Audio formats, downloads, and ZIP creation
│   │   ├── pauseAnalysis.ts # WAV conversion and analysis API
│   │   ├── results.ts      # JSON and CSV result formatting
│   │   ├── stimuli.ts      # Practice and main stimuli
│   │   └── types.ts        # Experiment data types
│   ├── index.css           # Tailwind entry
│   └── main.tsx            # React entry point
├── server/
│   ├── api.py              # Local analysis endpoint
│   ├── pause_detector.py   # Silero VAD pause detection
│   └── requirements.txt
├── vite.config.ts
├── package.json
└── README.md
```

## Current Limitations

- Data is only stored in memory until exported. Refreshing the page loses the current session.
- There is no participant management or automatic backup.
- Stimuli are hard-coded in `src/experiment/stimuli.ts`.
- `EXPERIMENTER_SCRIPT.md` and its PDF still describe the earlier experiment flow; revise them before using this branch in a participant session.
- The README describes the current MVP behavior, not a finalized research protocol.

## Development Notes

Run linting:

```bash
npm run lint
```

Before using the app in a real session, do a short test run in the target browser and confirm that:

- Microphone permission is granted.
- Audio files download correctly.
- The results JSON includes the expected number of practice and main trials.
- Pressing `Space` reliably advances the recording steps.
- Pause analysis completes, each candidate plays back correctly, and JSON/CSV exports contain the participant's decisions.
