import React, { useEffect, useRef, useState } from 'react';
import type { BackgroundSurveyResponse, MeaningKnowledge, PriorExposure, SurveyResponse } from '../experiment/types';
import { CardShell, PrimaryButton, SecondaryButton } from './Ui';

function likertOptions() {
  return [1, 2, 3, 4, 5];
}

function SurveyKeyword({ children }: { children: React.ReactNode }) {
  return <strong className="survey-keyword">{children}</strong>;
}

type SurveyQuestion = {
  key: keyof SurveyResponse;
  prompt: (stimulus: string) => React.ReactNode;
  lowLabel: string;
  highLabel: string;
};

const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    key: 'familiarity',
    prompt: (stimulus) => <>「{stimulus}」について、<br />どのくらい<SurveyKeyword>なじみ</SurveyKeyword>がありますか</>,
    lowLabel: 'まったくなじみがない',
    highLabel: 'とてもなじみがある',
  },
  {
    key: 'confidence',
    prompt: (stimulus) => <>「{stimulus}」の意味の説明や推測に、<br />どのくらい<SurveyKeyword>自信</SurveyKeyword>がありますか</>,
    lowLabel: 'まったく自信がない',
    highLabel: 'とても自信がある',
  },
  {
    key: 'listeningFreq',
    prompt: (stimulus) => (
      <>
        普段、会話・授業・動画・ニュースなどで、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>聞き</SurveyKeyword>ますか
      </>
    ),
    lowLabel: 'ほとんど聞かない',
    highLabel: 'とてもよく聞く',
  },
  {
    key: 'speakingFreq',
    prompt: (stimulus) => (
      <>
        普段、会話や発表などで、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>発話</SurveyKeyword>しますか
      </>
    ),
    lowLabel: 'ほとんど発話しない',
    highLabel: 'とてもよく発話する',
  },
  {
    key: 'paperReadingFreq',
    prompt: (stimulus) => (
      <>
        普段、本・新聞・紙の資料などで、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>見たり読んだり</SurveyKeyword>しますか
      </>
    ),
    lowLabel: 'ほとんど見ない・読まない',
    highLabel: 'とてもよく見る・読む',
  },
  {
    key: 'handwritingFreq',
    prompt: (stimulus) => (
      <>
        普段、手書きで、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>書き</SurveyKeyword>ますか
      </>
    ),
    lowLabel: 'ほとんど書かない',
    highLabel: 'とてもよく書く',
  },
  {
    key: 'screenReadingFreq',
    prompt: (stimulus) => (
      <>
        普段、ウェブサイト・SNS・電子書籍などの画面で、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>見たり読んだり</SurveyKeyword>しますか
      </>
    ),
    lowLabel: 'ほとんど見ない・読まない',
    highLabel: 'とてもよく見る・読む',
  },
  {
    key: 'digitalInputFreq',
    prompt: (stimulus) => (
      <>
        普段、スマートフォンやPCで、<br />
        「{stimulus}」をどのくらい<SurveyKeyword>入力</SurveyKeyword>しますか
      </>
    ),
    lowLabel: 'ほとんど入力しない',
    highLabel: 'とてもよく入力する',
  },
];

const CHOICE_SYMBOLS = ['○', '△', '×'];

const OTHER_LANGUAGE_OPTIONS = [
  '中国語',
  '韓国語',
  'フランス語',
  'オランダ語',
  'ドイツ語',
  'スペイン語',
  'ポルトガル語',
  'その他',
];

export function LexicalKnowledgeForm({
  stimulus,
  onSubmit,
}: {
  stimulus: string;
  onSubmit: (priorExposure: PriorExposure, meaningKnowledge: MeaningKnowledge) => void;
}) {
  const [priorExposure, setPriorExposure] = useState<PriorExposure | ''>('');
  const [meaningKnowledge, setMeaningKnowledge] = useState<MeaningKnowledge | ''>('');

  return (
    <CardShell className="max-w-5xl">
      <div className="space-y-8">
        <h2 className="text-4xl font-semibold text-slate-900">文字列について</h2>
        <p className="text-4xl font-medium text-slate-800">{stimulus}</p>
        <fieldset className="space-y-3">
          <legend className="text-2xl font-medium">この文字列を以前に見聞きしたことがありますか。</legend>
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {([['yes', 'ある'], ['unsure', '分からない'], ['no', 'ない']] as const).map(([value, label], index) => (
              <label key={value} className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-slate-200 py-4 text-base hover:border-sky-300 has-checked:border-sky-600 has-checked:bg-sky-50 has-focus-visible:ring-2 sm:flex-row sm:text-2xl">
                <input className="sr-only" type="radio" name="priorExposure" checked={priorExposure === value} onChange={() => setPriorExposure(value)} />
                <span aria-hidden="true" className="text-3xl font-semibold">{CHOICE_SYMBOLS[index]}</span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="text-2xl font-medium">この文字列全体の意味は分かりますか。</legend>
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {([['known', '分かる'], ['inferred', '推測できる'], ['unknown', '分からない']] as const).map(([value, label], index) => (
              <label key={value} className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-slate-200 py-4 text-base hover:border-sky-300 has-checked:border-sky-600 has-checked:bg-sky-50 has-focus-visible:ring-2 sm:flex-row sm:text-2xl">
                <input className="sr-only" type="radio" name="meaningKnowledge" checked={meaningKnowledge === value} onChange={() => setMeaningKnowledge(value)} />
                <span aria-hidden="true" className="text-3xl font-semibold">{CHOICE_SYMBOLS[index]}</span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-lg text-slate-600">推測や「分からない」もそのまま回答してください。正誤は判定しません。</p>
        <PrimaryButton onClick={() => onSubmit(priorExposure as PriorExposure, meaningKnowledge as MeaningKnowledge)} disabled={!priorExposure || !meaningKnowledge}>
          {meaningKnowledge === 'unknown' ? 'アンケートへ進む' : '意味の回答へ進む'}
        </PrimaryButton>
      </div>
    </CardShell>
  );
}

export function SurveyForm({
  stimulus,
  onSubmit,
}: {
  stimulus: string;
  onSubmit: (response: SurveyResponse) => void;
}) {
  const [responses, setResponses] = useState<Partial<SurveyResponse>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const advanceTimerRef = useRef<number | null>(null);

  const currentQuestion = SURVEY_QUESTIONS[questionIndex];
  const currentValue = responses[currentQuestion.key] ?? null;
  const isLastQuestion = questionIndex === SURVEY_QUESTIONS.length - 1;

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current != null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  function selectResponse(value: number) {
    if (isAdvancing) return;

    const nextResponses = {
      ...responses,
      [currentQuestion.key]: value,
    };

    setResponses(nextResponses);
    setIsAdvancing(true);

    if (advanceTimerRef.current != null) {
      window.clearTimeout(advanceTimerRef.current);
    }

    if (!isLastQuestion) {
      advanceTimerRef.current = window.setTimeout(() => {
        setQuestionIndex((prev) => prev + 1);
        setIsAdvancing(false);
        advanceTimerRef.current = null;
      }, 280);
      return;
    }

    const completed = SURVEY_QUESTIONS.every((question) => nextResponses[question.key] != null);
    if (!completed) {
      setIsAdvancing(false);
      alert('未回答の質問があります。');
      return;
    }

    advanceTimerRef.current = window.setTimeout(() => {
      onSubmit({
        familiarity: nextResponses.familiarity!,
        confidence: nextResponses.confidence!,
        listeningFreq: nextResponses.listeningFreq!,
        speakingFreq: nextResponses.speakingFreq!,
        paperReadingFreq: nextResponses.paperReadingFreq!,
        handwritingFreq: nextResponses.handwritingFreq!,
        screenReadingFreq: nextResponses.screenReadingFreq!,
        digitalInputFreq: nextResponses.digitalInputFreq!,
      });
      advanceTimerRef.current = null;
    }, 280);
  }

  return (
    <CardShell className="max-w-7xl">
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <h2 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-5xl">アンケート</h2>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-2xl font-semibold text-slate-600">
            {questionIndex + 1} / {SURVEY_QUESTIONS.length}
          </div>
        </div>

        <LikertQuestion
          prompt={currentQuestion.prompt(stimulus)}
          lowLabel={currentQuestion.lowLabel}
          highLabel={currentQuestion.highLabel}
          value={currentValue}
          onChange={selectResponse}
          disabled={isAdvancing}
        />

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SecondaryButton
            onClick={() => setQuestionIndex((prev) => Math.max(prev - 1, 0))}
            disabled={questionIndex === 0 || isAdvancing}
          >
            戻る
          </SecondaryButton>
          <p className="text-2xl leading-9 text-slate-500">
            {isLastQuestion ? 'マウスで数字を選ぶと、この文字列の回答が終わります。' : 'マウスで数字を選ぶと次の質問に進みます。'}
          </p>
        </div>
      </div>
    </CardShell>
  );
}

export function BackgroundSurveyForm({
  onSubmit,
}: {
  onSubmit: (response: BackgroundSurveyResponse) => void;
}) {
  const [japaneseNative, setJapaneseNative] = useState<BackgroundSurveyResponse['japaneseNative'] | ''>('');
  const [japaneseLearningPeriod, setJapaneseLearningPeriod] = useState('');
  const [japaneseCertification, setJapaneseCertification] = useState('');
  const [englishProficiency, setEnglishProficiency] = useState('');
  const [selectedOtherLanguages, setSelectedOtherLanguages] = useState<string[]>([]);
  const [otherLanguageDetail, setOtherLanguageDetail] = useState('');

  const trimmedLearningPeriod = japaneseLearningPeriod.trim();
  const trimmedCertification = japaneseCertification.trim();
  const trimmedEnglish = englishProficiency.trim();
  const trimmedOtherLanguageDetail = otherLanguageDetail.trim();
  const needsOtherLanguageDetail = selectedOtherLanguages.includes('その他');
  const canSubmit =
    japaneseNative !== '' &&
    (japaneseNative === 'yes' || trimmedLearningPeriod.length > 0) &&
    (japaneseNative === 'yes' || trimmedCertification.length > 0) &&
    (!needsOtherLanguageDetail || trimmedOtherLanguageDetail.length > 0);

  function toggleOtherLanguage(language: string) {
    setSelectedOtherLanguages((prev) => (
      prev.includes(language)
        ? prev.filter((item) => item !== language)
        : [...prev, language]
    ));
  }

  function formatOtherLanguages() {
    const selected = selectedOtherLanguages.filter((language) => language !== 'その他');
    if (needsOtherLanguageDetail) {
      selected.push(`その他: ${trimmedOtherLanguageDetail}`);
    }
    return selected.length > 0 ? selected.join('; ') : 'なし';
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (japaneseNative === '' || !canSubmit) {
      alert('未回答の項目があります。');
      return;
    }

    onSubmit({
      japaneseNative,
      japaneseLearningPeriod: japaneseNative === 'yes' ? '母語' : trimmedLearningPeriod,
      japaneseCertification: japaneseNative === 'yes' ? '母語のため該当なし' : trimmedCertification,
      englishProficiency: trimmedEnglish,
      otherLanguages: formatOtherLanguages(),
    });
  }

  return (
    <CardShell className="max-w-7xl">
      <form className="space-y-8" onSubmit={submit}>
        <div className="space-y-3">
          <h2 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-5xl">背景アンケート</h2>
          <p className="text-2xl leading-9 text-slate-600">
            最後に、言語背景について回答してください。
          </p>
        </div>

        <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <fieldset className="space-y-4">
            <legend className="text-3xl font-semibold text-slate-900">日本語は母語ですか</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <ChoiceButton
                selected={japaneseNative === 'yes'}
                onClick={() => setJapaneseNative('yes')}
              >
                はい
              </ChoiceButton>
              <ChoiceButton
                selected={japaneseNative === 'no'}
                onClick={() => setJapaneseNative('no')}
              >
                いいえ
              </ChoiceButton>
            </div>
          </fieldset>

          {japaneseNative === 'no' && (
            <>
              <LabeledTextInput
                label="日本語の学習期間"
                value={japaneseLearningPeriod}
                onChange={setJapaneseLearningPeriod}
                placeholder="例: 3年、6か月"
              />

              <LabeledTextInput
                label="日本語の資格・試験"
                value={japaneseCertification}
                onChange={setJapaneseCertification}
                placeholder="例: JLPT N1、J.TEST 700点、なし"
              />
            </>
          )}

          <LabeledTextInput
            label="英語能力・試験"
            value={englishProficiency}
            onChange={setEnglishProficiency}
            placeholder="例: TOEIC 800点、TOEFL iBT 90、IELTS 6.5、英検準1級、なし"
          />

          <fieldset className="space-y-4">
            <legend className="text-3xl font-semibold text-slate-900">その他に使用できる言語</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {OTHER_LANGUAGE_OPTIONS.map((language) => (
                <MultiChoiceButton
                  key={language}
                  selected={selectedOtherLanguages.includes(language)}
                  onClick={() => toggleOtherLanguage(language)}
                >
                  {language}
                </MultiChoiceButton>
              ))}
            </div>
          </fieldset>

          {needsOtherLanguageDetail && (
            <LabeledTextInput
              label="その他の言語"
              value={otherLanguageDetail}
              onChange={setOtherLanguageDetail}
              placeholder="例: イタリア語、ベトナム語"
            />
          )}
        </div>

        <div className="flex justify-end">
          <PrimaryButton disabled={!canSubmit} onClick={() => undefined}>
            回答を送信する
          </PrimaryButton>
        </div>
      </form>
    </CardShell>
  );
}

function ChoiceButton({
  children,
  selected,
  onClick,
}: {
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-16 rounded-2xl border px-6 py-4 text-2xl font-semibold transition ${selected
        ? 'border-sky-500 bg-sky-500 text-white shadow-lg shadow-sky-200'
        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
        }`}
    >
      {children}
    </button>
  );
}

function MultiChoiceButton({
  children,
  selected,
  onClick,
}: {
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-14 items-center justify-center rounded-2xl border px-4 py-3 text-2xl font-semibold transition ${selected
        ? 'border-sky-500 bg-sky-500 text-white shadow-lg shadow-sky-200'
        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
        }`}
      aria-pressed={selected}
    >
      {children}
    </button>
  );
}

function LabeledTextInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-3xl font-semibold text-slate-900">{label}</span>
      <input
        className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 text-2xl text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

function LikertQuestion({
  prompt,
  lowLabel,
  highLabel,
  value,
  onChange,
  disabled = false,
}: {
  prompt: React.ReactNode;
  lowLabel: string;
  highLabel: string;
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h3 className="whitespace-pre-line text-4xl font-normal leading-snug text-slate-800">{prompt}</h3>

      <div className="mt-6 flex items-stretch justify-between gap-4 text-2xl font-semibold text-slate-800">
        <span className="flex min-h-14 max-w-[45%] items-center rounded-2xl bg-slate-100 px-4 py-3 text-left leading-7">{lowLabel}</span>
        <span className="flex min-h-14 max-w-[45%] items-center justify-end rounded-2xl bg-slate-100 px-4 py-3 text-right leading-7">{highLabel}</span>
      </div>

      <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-3">
        {likertOptions().map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            disabled={disabled}
            className={`min-h-16 rounded-2xl border px-0 py-3 text-3xl font-semibold transition duration-150 ${value === n
              ? 'scale-105 border-sky-500 bg-sky-500 text-white shadow-lg shadow-sky-200'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
          >
            {n}
          </button>
        ))}
      </div>
    </section>
  );
}
