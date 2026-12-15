# Reading Experiment 2

A browser-based Japanese reading experiment. Participants read one displayed string at a time, report prior exposure and meaning knowledge, answer about its meaning by voice, and complete post-trial ratings. The app records audio locally and exports the collected results.

## What This App Does

This project supports a simple experiment flow:

1. Enter a participant `Subject ID`, choose the minimum pause duration (250 ms by default, adjustable from 100 to 2000 ms), and choose whether to skip practice.
2. Allow microphone access and optionally choose an input device.
3. Complete the paper participation and recording consent procedure outside the app.
4. Read the experiment instructions. The app does not collect electronic consent.
5. Confirm that the participant understands the instructions before practice, with an option to review them again.
6. Complete 3 practice trials using the same flow as the main trials, or select `練習をスキップする` on the setup screen to go straight to the main-trial confirmation.
7. Confirm that the participant is ready for the main trials. If practice was completed, the final practice trial can be repeated.
8. Complete all 36 main trials in three internally balanced blocks of 12. After each reading recording, pause analysis starts in the background.
9. The participant rests while the experimenter checks all recordings, adds missed intervals, records mora positions or uncertainty, and prepares a shortlist. Only shortlisted intervals are shown for participant review. If none remain, proceed to the background survey. In JSON (`decisionBy`) and the pause CSV (`decision_by`), `experimenter` identifies false detections excluded during screening and `participant` identifies answers from the interview.
10. Complete a final background questionnaire about Japanese and English language experience.
11. Download the results JSON, CSV files, and all recorded audio files.

Each trial contains:

- A standby screen that confirms hand placement and starts the countdown with `Space`.
- A 3-second countdown.
- A displayed stimulus string without boundary cues.
- A reading-aloud recording, stopped by pressing `Space`.
- Prior exposure (`ある` / `分からない` / `ない`) and whole-string meaning knowledge (`分かる` / `推測できる` / `分からない`).
- A meaning recording for the same string only when the participant selects `分かる` or `推測できる`; selecting `分からない` goes directly to ratings and leaves meaning-audio fields empty.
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

For a short local test with only H01 and H02 (six stimuli), open `http://127.0.0.1:5173/?testGroups=H01,H02` while the services are running. The setup screen labels this as a test run, and the selected group IDs are saved in the result metadata. Open the URL without `testGroups` for all 36 stimuli. Keep the complete list in `experiment2Stimuli.ts`; its load-time validation intentionally rejects a shortened formal list.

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
- `<subjectId>_positions.csv`
- `audio/` folder with all reading and meaning recordings

The completion screen reminds the participant to remove the clip-on microphone. Download the ZIP and check its contents before closing or refreshing the page.

### Results JSON

The downloaded JSON file is named:

```text
<subjectId>_results.json
```

It contains:

- Participant metadata
- Consent method (`paper`); the app does not verify or store a signed form
- Browser user agent
- Practice and main stimulus order, block assignment, random seed, and counterbalance index
- Whether practice was skipped (`practiceSkipped`); skipped sessions have an empty practice order and no practice trials
- Minimum pause duration selected at setup (`pauseThresholdMs`)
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

It contains one row per completed trial, including the stimulus, group, condition, script, mora metadata, target and structural boundary fields, block index, prior exposure, meaning knowledge, response times, survey scores, pause-review status and counts, and audio file names. Practice rows have blank Experiment 2 metadata.

### Pause CSV

`<subjectId>_pauses.csv` contains one row per automatically detected or manually added main-trial candidate, including its interval, source, confirmation, reason, note, manually assigned mora position, target/boundary/even-position flags, reading error and self repair. The detector combines Silero VAD with an adaptive energy check. Internal gaps at least as long as the selected minimum (250 ms by default) are candidates; leading and trailing silence is excluded. The Silero threshold remains 0.35. The detector does **not** align audio to morae; the experimenter must check the recording and assign positions.

`<subjectId>_positions.csv` has one row for every internal mora position of every main trial. `pause_status` is `present`, `absent`, or `indeterminate`. `absent` is used only when the experimenter confirms a complete review with all confirmed pauses positioned; analysis failure, reading error and uncertain review do not become absence. C-condition target positions are matched comparison positions, never structural boundaries.

### Pause Reason Categories

The participant-facing choices are adapted from Godde, Bosse, and Bailly (2020), [*A review of reading prosody acquisition and development*](https://doi.org/10.1007/s11145-019-09968-1), *Reading and Writing*, 33, 399–426 (see p. 403). That review distinguishes hesitation, breathing, and syntactic pauses in oral reading. This experiment presents isolated words, so the syntactic category is omitted. Participants can report `hesitation` (thinking about the reading or pronunciation), `breath` (taking a breath), `intentional` (deliberately inserting a pause), `other` (with a required note), or `unknown` (cannot remember). The intentional category is an experiment-specific addition for differences in individual reading style, not a separate category validated by that review. Self-correction and external interruption can be described under `other`; a recording artifact should instead be marked as not an actual pause.

This is an adaptation of a review of children's text reading, not a validated questionnaire for Japanese isolated-word reading. The selected category is a retrospective participant report, not a cause inferred from the waveform. Review occurs after all main words have been read, so the delay between reading and reporting should be described in the study method.

### Audio Files

Each completed trial has a reading recording. The ZIP also includes a meaning recording for trials where the participant gave a spoken response.

```text
practice_001_reading.webm
practice_001_meaning.webm
trial_001_reading.webm
trial_001_meaning.webm
```

The exact MIME type is selected from browser-supported WebM options.

## Stimuli

The 36 Experiment 2 candidate stimuli are centralized in `src/experiment/experiment2Stimuli.ts`; the former Experiment 1 list is preserved separately in `src/experiment/experiment1Stimuli.ts`. `src/experiment/stimuli.ts` selects Experiment 2 and keeps three practice items.

- Twelve matched triplets contain A (`existing_compound`), B (`novel_compound`) and C (`nonword`), with six hiragana and six katakana stimuli per condition.
- A/B have a researcher-defined structural boundary. C has an empty boundary list and only a matched `targetPosition`. All positions use 1-based **mora** indexing; `targetCharacterPosition` is also stored.
- All 36 appear once. Each block contains four per condition, six per script and two per condition/script; A/B/C of a triplet occupy separate blocks. Within-block order is seeded and searches for orders without three consecutive stimuli of one condition or adjacent shared components.
- At least five other stimuli separate successive members of the same triplet, including across block boundaries. Short tests with fewer than six groups use a gap of one less than the number of selected groups. For example, H01 and H02 alternate in a two-group test.
- The six possible triplet condition orders cycle with sequential numeric Subject IDs (`S001`–`S006`, etc.). Other IDs map deterministically to a condition order but do not guarantee sample-level balance. The actual order, block orders, seed and counterbalance index are saved in JSON.
- The app shows a plain string without structure hints. The default 250 ms pause threshold remains adjustable at setup, so use the same setting for comparable sessions.

## Project Structure

```text
.
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── App.tsx             # Experiment flow, recording, and export actions
│   ├── components/
│   │   ├── AudioAnalysisCharts.tsx # Waveform and spectrogram during replay
│   │   ├── Forms.tsx       # Trial and background questionnaires
│   │   ├── PauseReviewForm.tsx # Main-round pause review
│   │   └── Ui.tsx          # Shared interface components
│   ├── experiment/
│   │   ├── files.ts        # Audio formats, downloads, and ZIP creation
│   │   ├── pauseAnalysis.ts # WAV conversion and analysis API
│   │   ├── results.ts      # JSON and CSV result formatting
│   │   ├── experiment1Stimuli.ts # Archived Experiment 1 main stimuli
│   │   ├── experiment2Stimuli.ts # Experiment 2 triplets and seeded order
│   │   ├── positionResults.ts # Per-mora pause status
│   │   ├── stimuli.ts      # Practice stimuli and active main selection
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
- Experiment 2 stimuli are centralized in a separate TypeScript configuration file; edit only the triplet rows after pilot review.
- The experimenter script PDF still describes the earlier consent screen and year; regenerate it from the updated Markdown script before using it in a participant session.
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
