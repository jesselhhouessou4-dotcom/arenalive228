import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cmDb, cmJoin, cmScores, cmState, cmTick, cmVote } from "@/lib/cm-api";
import {
  clearSession,
  clockOffsetMs,
  CM_COLORS,
  CM_POLL_MS,
  CM_TITLE,
  cmErr,
  formatTimer,
  isSessionError,
  loadSession,
  majoritySide,
  minoritySide,
  myCamp,
  outcomeText,
  percentages,
  rankScores,
  remainingSeconds,
  saveSession,
  unanimeMessage,
  type CmChoice,
  type CmQuestionView,
  type CmScore,
  type CmTick,
  type CmSession_,
  type CmState,
} from "@/lib/cm";

const C = CM_COLORS;

const CSS = `
.cm-root{min-height:100dvh;background:${C.dark};color:#f4effc;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.cm-wrap{max-width:560px;margin:0 auto;padding:20px 16px 48px}
.cm-card{background:#25262a;border:1px solid #3a3b41;border-radius:20px;padding:18px}
.cm-btn{width:100%;border:0;border-radius:16px;padding:16px;font-size:17px;font-weight:700;cursor:pointer;background:${C.violet};color:#fff}
.cm-btn:disabled{opacity:.5}
.cm-opt{display:block;width:100%;text-align:left;border:2px solid #3a3b41;background:#25262a;color:inherit;border-radius:18px;padding:16px;font-size:17px;font-weight:600;cursor:pointer}
.cm-opt[aria-pressed=true]{border-color:${C.lavender};background:#33304a}
.cm-in{width:100%;box-sizing:border-box;border-radius:14px;border:1px solid #4a4b52;background:#1a1b1d;color:inherit;padding:14px;font-size:16px}
.cm-bar{height:14px;border-radius:99px;background:#3a3b41;overflow:hidden}
.cm-bar>i{display:block;height:100%;background:${C.violet};transition:width .6s ease}
.cm-bar.win>i{background:${C.lavender}}
.cm-pill{display:inline-block;border-radius:99px;padding:2px 10px;font-size:12px;background:#3a3b41;margin:2px 4px 2px 0}
.cm-conf{position:fixed;inset:0;pointer-events:none;overflow:hidden}
.cm-conf i{position:absolute;top:-12px;width:9px;height:14px;opacity:.9;animation:cmfall linear infinite}
@keyframes cmfall{to{transform:translateY(110vh) rotate(720deg)}}
@keyframes cmpop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
.cm-badge{animation:cmpop .5s ease both}
@media (prefers-reduced-motion:reduce){.cm-conf{display:none}.cm-badge{animation:none}.cm-bar>i{transition:none}}
`;

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: ((i * 13) % 30) / 10,
        dur: 3 + ((i * 7) % 20) / 10,
        color: i % 3 === 0 ? C.lavender : i % 3 === 1 ? C.violet : "#ffffff",
      })),
    [],
  );
  return (
    <div className="cm-conf" aria-hidden="true">
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="cm-root">
      <style>{CSS}</style>
      <div className="cm-wrap">
        <h1
          style={{
            fontSize: 13,
            letterSpacing: 2,
            textTransform: "uppercase",
            color: C.lavender,
            margin: "0 0 16px",
          }}
        >
          {CM_TITLE}
        </h1>
        {children}
      </div>
    </div>
  );
}

function Join({ onDone }: { onDone: (s: CmSession_) => void }) {
  const [code, setCode] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await cmJoin(code.trim(), pseudo.trim());
      const s = { token: r.token, pseudo: r.pseudo };
      saveSession(s);
      onDone(s);
    } catch (x) {
      setErr(cmErr(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell>
      <form className="cm-card" onSubmit={go} style={{ display: "grid", gap: 12 }}>
        <p style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Tu préfères ?</p>
        <p style={{ margin: 0, opacity: 0.8 }}>
          Vote en secret, puis essaie de convaincre la majorité.
        </p>
        <input
          className="cm-in"
          placeholder="Code de la partie"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
        />
        <input
          className="cm-in"
          placeholder="Ton pseudo (2 à 20 caractères)"
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          maxLength={20}
          autoComplete="off"
        />
        {err && (
          <p role="alert" style={{ margin: 0, color: "#ffb4b4" }}>
            {err}
          </p>
        )}
        <button className="cm-btn" disabled={busy || !code.trim() || pseudo.trim().length < 2}>
          {busy ? "Connexion…" : "Rejoindre"}
        </button>
      </form>
    </Shell>
  );
}

function QuestionBlock({ q, children }: { q: CmQuestionView; children?: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {q.image_url && (
        <img
          src={q.image_url}
          alt=""
          style={{ width: "100%", borderRadius: 18, maxHeight: 260, objectFit: "cover" }}
        />
      )}
      <p style={{ margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>{q.title}</p>
      {children}
    </div>
  );
}

function OptionImg({ url }: { url: string | null }) {
  return url ? (
    <img
      src={url}
      alt=""
      style={{
        width: "100%",
        borderRadius: 12,
        maxHeight: 140,
        objectFit: "cover",
        marginBottom: 8,
      }}
    />
  ) : null;
}

function Bars({
  q,
  a,
  b,
  me,
  win,
}: {
  q: CmQuestionView;
  a: number;
  b: number;
  me: CmChoice | null | undefined;
  win?: CmChoice | null;
}) {
  const p = percentages(a, b);
  const row = (side: CmChoice, label: string, n: number, pc: number) => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 700 }}>
        <span>
          {label}
          {me === side ? " · ton choix" : ""}
        </span>
        <span>
          {pc}% ({n})
        </span>
      </div>
      <div
        className={`cm-bar${win === side ? " win" : ""}`}
        role="img"
        aria-label={`${label} : ${pc}%`}
      >
        <i style={{ width: `${pc}%` }} />
      </div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {row("a", q.option_a, a, p.a)}
      {row("b", q.option_b, b, p.b)}
    </div>
  );
}

function Pseudos({ label, list }: { label: string; list: string[] }) {
  return (
    <div>
      <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 2 }}>{label}</div>
      {list.length ? (
        list.map((p) => (
          <span key={p} className="cm-pill">
            {p}
          </span>
        ))
      ) : (
        <span style={{ opacity: 0.5 }}>—</span>
      )}
    </div>
  );
}

function Scoreboard({ scores, me }: { scores: CmScore[]; me: string }) {
  if (scores.length === 0) return null;
  const ranked = rankScores(scores);
  return (
    <div className="cm-card" style={{ marginTop: 14 }}>
      <p style={{ margin: "0 0 8px", fontWeight: 800 }}>🏅 Classement</p>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
        {ranked.slice(0, 10).map((s) => (
          <li
            key={s.pseudo}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              fontWeight: s.pseudo === me ? 800 : 500,
              color: s.pseudo === me ? C.lavender : undefined,
            }}
          >
            <span>
              {s.rank}. {s.pseudo}
            </span>
            <span>
              {s.points} pt{s.points > 1 ? "s" : ""}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Game({ session, onLost }: { session: CmSession_; onLost: () => void }) {
  const [st, setSt] = useState<CmState | null>(null);
  const [err, setErr] = useState("");
  const [offset, setOffset] = useState(0);
  const [tick, setTick] = useState(0);
  const [pending, setPending] = useState<CmChoice | null>(null);
  const [auto, setAuto] = useState<CmTick | null>(null);
  const [scores, setScores] = useState<CmScore[]>([]);
  const lastRev = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const t = await cmTick().catch(() => null); // fait avancer le mode automatique quand l'échéance est passée
      const s = await cmState(session.token);
      setAuto(t);
      setSt(s);
      if (s.step === "verdict" || s.step === "fin")
        setScores(await cmScores(session.token).catch(() => []));
      setOffset(clockOffsetMs(s.now));
      setErr("");
      lastRev.current = s.rev;
    } catch (e) {
      if (isSessionError(e)) {
        clearSession();
        onLost();
      } else setErr("Connexion perdue… nouvelle tentative.");
    }
  }, [session.token, onLost]);

  useEffect(() => {
    void refresh();
    const poll = setInterval(refresh, CM_POLL_MS);
    const ch = cmDb
      .channel(`cm-live-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cm_live" },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      clearInterval(poll);
      void cmDb.removeChannel(ch);
    };
  }, [refresh]);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);

  const vote = async (c: CmChoice) => {
    setPending(c);
    try {
      await cmVote(session.token, c);
      await refresh();
    } catch (e) {
      setErr(cmErr(e));
    } finally {
      setPending(null);
    }
  };

  if (!st)
    return (
      <Shell>
        <p>Chargement…</p>
      </Shell>
    );
  const q = st.question;
  const secs = remainingSeconds(st.debate_ends_at, new Date(Date.now() + offset + tick * 0));
  const nextIn =
    auto?.auto && auto.next_at
      ? remainingSeconds(auto.next_at, new Date(Date.now() + offset + tick * 0))
      : null;
  const countdown =
    nextIn !== null && st.step !== "fin" && st.step !== "defense" ? (
      <p style={{ margin: "0 0 10px", fontSize: 13, color: C.lavender }}>
        ⏱ Étape suivante dans {formatTimer(nextIn)}
      </p>
    ) : null;
  const scoreboard = <Scoreboard scores={scores} me={st.pseudo} />;
  const header = (
    <p style={{ margin: "0 0 12px", opacity: 0.7, fontSize: 14 }}>
      {st.pseudo}
      {st.round_no ? ` · Question ${st.round_no}` : ""}
    </p>
  );
  const head = (
    <>
      {header}
      {countdown}
    </>
  );
  const note = err ? (
    <p role="status" style={{ color: "#ffd9a0", fontSize: 14 }}>
      {err}
    </p>
  ) : null;

  if (st.step === "aucune" || st.step === "attente" || !q) {
    return (
      <Shell>
        {head}
        <div className="cm-card" style={{ textAlign: "center" }}>
          <p style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>
            {st.step === "fin" ? "Partie terminée" : "On attend la prochaine question…"}
          </p>
          <p style={{ opacity: 0.7 }}>
            {st.step === "fin"
              ? "Merci d'avoir joué !"
              : "Garde cet écran ouvert, il se met à jour tout seul."}
          </p>
        </div>
        {st.step === "fin" && scoreboard}
        {note}
      </Shell>
    );
  }

  if (st.step === "vote1" || st.step === "vote2") {
    const mine = st.step === "vote1" ? st.my_vote1 : st.my_vote2;
    const second = st.step === "vote2";
    const canVote = !second || !!st.my_vote1;
    return (
      <Shell>
        {head}
        <QuestionBlock q={q}>
          <p style={{ margin: 0, color: C.lavender, fontWeight: 700 }}>
            {second ? "2e vote : as-tu changé d'avis ?" : "1er vote, en secret"}
          </p>
          {(["a", "b"] as const).map((s) => (
            <button
              key={s}
              className="cm-opt"
              aria-pressed={mine === s}
              disabled={!canVote || pending !== null}
              onClick={() => vote(s)}
            >
              <OptionImg url={s === "a" ? q.image_a_url : q.image_b_url} />
              {s === "a" ? q.option_a : q.option_b}
            </button>
          ))}
          {!canVote && (
            <p style={{ margin: 0, opacity: 0.8 }}>
              Tu as rejoint après le 1er vote : regarde bien la suite !
            </p>
          )}
          <p style={{ margin: 0, opacity: 0.8 }}>
            {mine ? "Vote enregistré, tu peux encore changer jusqu'à la clôture. " : ""}
            {st.votes_done ?? 0}/{st.votes_expected ?? 0} ont voté
          </p>
        </QuestionBlock>
        {note}
      </Shell>
    );
  }

  const r1 = st.results1;
  const camp = myCamp(st.my_vote1, r1?.majority);

  if (st.step === "revele1" || st.step === "defense") {
    const minority = minoritySide(r1?.majority);
    const tie = r1?.majority === "egalite";
    return (
      <Shell>
        {head}
        <QuestionBlock q={q}>
          {r1 && <Bars q={q} a={r1.a} b={r1.b} me={st.my_vote1} win={majoritySide(r1.majority)} />}
          {r1 && r1.majority === "unanime" ? (
            <p style={{ fontWeight: 700 }}>{unanimeMessage(st.round_no ?? 0)}</p>
          ) : (
            r1 && (
              <div className="cm-card" style={{ display: "grid", gap: 8 }}>
                <Pseudos label={`Ont choisi « ${q.option_a} »`} list={r1.voters_a} />
                <Pseudos label={`Ont choisi « ${q.option_b} »`} list={r1.voters_b} />
              </div>
            )
          )}
          {camp && camp !== "unanime" && (
            <p style={{ margin: 0, color: C.lavender, fontWeight: 700 }}>
              {camp === "majorite"
                ? "Tu es dans la majorité."
                : camp === "minorite"
                  ? "Tu es dans la minorité."
                  : "Égalité parfaite !"}
            </p>
          )}
          {st.step === "defense" && (
            <div className="cm-card" style={{ textAlign: "center" }}>
              <p style={{ margin: 0, fontWeight: 800 }}>
                {tie
                  ? "Chaque camp a la parole pour convaincre l'autre !"
                  : "À la minorité de défendre son choix et de convaincre la majorité !"}
              </p>
              {!tie && minority && (
                <p style={{ margin: "6px 0 0", opacity: 0.8 }}>
                  Camp minoritaire : « {minority === "a" ? q.option_a : q.option_b} »
                </p>
              )}
              {secs !== null && (
                <p style={{ fontSize: 40, fontWeight: 800, margin: "8px 0 0" }}>
                  {formatTimer(secs)}
                </p>
              )}
            </div>
          )}
        </QuestionBlock>
        {note}
      </Shell>
    );
  }

  // verdict
  const r2 = st.results2;
  const o = outcomeText(st.outcome);
  const flipped = st.outcome === "inverse";
  return (
    <Shell>
      {flipped && <Confetti />}
      {head}
      <QuestionBlock q={q}>
        <div
          className="cm-card cm-badge"
          style={{ textAlign: "center", borderColor: flipped ? C.lavender : undefined }}
        >
          {flipped && (
            <p style={{ fontSize: 40, margin: 0 }} aria-hidden="true">
              🏆
            </p>
          )}
          <p style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
            {st.outcome === "unanime" ? "Unanimité !" : o.title}
          </p>
          <p style={{ margin: "6px 0 0", opacity: 0.85 }}>
            {st.outcome === "unanime" ? unanimeMessage(st.round_no ?? 0) : o.text}
          </p>
        </div>
        {st.outcome !== "unanime" && r1 && r2 && (
          <div style={{ display: "grid", gap: 14 }}>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 700, opacity: 0.8 }}>Avant</p>
              <Bars q={q} a={r1.a} b={r1.b} me={st.my_vote1} win={majoritySide(r1.majority)} />
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 700, opacity: 0.8 }}>Après</p>
              <Bars
                q={q}
                a={r2.a}
                b={r2.b}
                me={st.my_vote2}
                win={r2.a === r2.b ? null : r2.a > r2.b ? "a" : "b"}
              />
            </div>
            <div className="cm-card" style={{ display: "grid", gap: 8 }}>
              <Pseudos label={`Maintenant pour « ${q.option_a} »`} list={r2.voters_a} />
              <Pseudos label={`Maintenant pour « ${q.option_b} »`} list={r2.voters_b} />
            </div>
          </div>
        )}
      </QuestionBlock>
      {scoreboard}
      {note}
    </Shell>
  );
}

export function ConvaincreMajoriteApp() {
  const [session, setSession] = useState<CmSession_ | null | undefined>(undefined);
  useEffect(() => setSession(loadSession()), []);
  const lost = useCallback(() => setSession(null), []);
  if (session === undefined)
    return (
      <Shell>
        <p>Chargement…</p>
      </Shell>
    );
  if (!session) return <Join onDone={setSession} />;
  return <Game session={session} onLost={lost} />;
}
