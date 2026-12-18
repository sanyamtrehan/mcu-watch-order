"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useGSAP } from "@gsap/react";
import { Check, Cloud, RotateCcw, UserRound } from "lucide-react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SoundToggle } from "@/components/sound-toggle";
import { ResumeControl } from "@/components/resume-control";
import { useResumeProgress } from "@/lib/progress/use-resume-progress";
import { formatResumePosition } from "@/lib/progress/local-progress";
import { WatchUndoToast } from "@/components/watch-undo-toast";
import type { DashboardUnit, ReleaseOrderCatalog } from "@/lib/catalog/dashboard";
import { playScrollChime } from "@/lib/ui/scroll-chime";
import { LOCAL_PROGRESS_EVENT, LOCAL_PROGRESS_KEY, parseLocalProgress, writeLocalProgress } from "@/lib/progress/local-progress";
import { appendLocalWatchHistory, LOCAL_WATCH_HISTORY_EVENT, LOCAL_WATCH_HISTORY_KEY, parseLocalWatchHistory, type WatchHistoryEntry } from "@/lib/progress/watch-history";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);
type Account = { id: string; email: string };
type Props = { catalog: ReleaseOrderCatalog; account: Account | null; initialRemotePositions: Record<string, number>; initialRemoteWatchedUnitIds: string[]; initialRemoteHistory: WatchHistoryEntry[] };
type PendingUndo = { unit: DashboardUnit; restoreWatched: boolean; message: string; position?: number };

export function LocalDashboard({ catalog, account, initialRemotePositions, initialRemoteWatchedUnitIds, initialRemoteHistory }: Props) {
  const { units } = catalog;
  const shell = useRef<HTMLElement>(null);
  const bootSequence = useRef<HTMLElement>(null);
  const heroChimed = useRef(false);
  const [remoteWatched, setRemoteWatched] = useState(() => new Set(initialRemoteWatchedUnitIds));
  const [remoteHistory, setRemoteHistory] = useState(initialRemoteHistory);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [merging, setMerging] = useState(false);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);
  const validIds = useMemo(() => new Set(units.map((unit) => unit.id)), [units]);
  const stored = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const storedHistory = useSyncExternalStore(subscribe, historySnapshot, serverSnapshot);
  const localWatched = useMemo(() => new Set(parseLocalProgress(stored, validIds).watchedUnitIds), [stored, validIds]);
  const localHistory = useMemo(() => parseLocalWatchHistory(storedHistory, validIds), [storedHistory, validIds]);
  const watchedIds = useMemo(() => account ? new Set([...localWatched, ...remoteWatched]) : localWatched, [account, localWatched, remoteWatched]);
  const resume = useResumeProgress(units, account, stored, watchedIds, initialRemotePositions);
  const recentHistory = (account ? remoteHistory : localHistory).slice(0, 5);

  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !bootSequence.current) return;
    gsap.from("[data-boot-reveal]", { opacity: 0, y: 22, duration: .8, stagger: .12, ease: "power3.out" });
    gsap.utils.toArray<HTMLElement>("[data-archive-stage]").forEach((stage) => {
      gsap.from(stage.querySelectorAll("[data-telemetry]"), { opacity: 0, y: 42, scale: .96, duration: .8, stagger: .1, ease: "power3.out", scrollTrigger: { trigger: stage, start: "top 78%" } });
    });
    gsap.to("[data-character-image]", { xPercent: -5, yPercent: -4, ease: "none", scrollTrigger: { trigger: "[data-marvel-stage]", start: "top bottom", end: "bottom top", scrub: true } });
    gsap.timeline({ scrollTrigger: { trigger: bootSequence.current, start: "top top", end: "+=110%", scrub: .75, pin: true, anticipatePin: 1, onLeave: () => { if (!heroChimed.current) { heroChimed.current = true; playScrollChime(); } } } })
      .to("[data-boot-copy]", { opacity: .16, y: -54, duration: .48 }, 0)
      .to("[data-boot-orbit]", { rotate: 126, scale: 1.18, duration: .7 }, 0)
      .to("[data-boot-core]", { scale: .42, y: 178, duration: .8, ease: "power2.inOut" }, 0)
      .to("[data-boot-status]", { opacity: 0, y: 24, duration: .35 }, .14)
      .to("[data-boot-grid]", { opacity: .12, scale: 1.18, duration: .75 }, 0);
    if (window.matchMedia("(min-width: 901px)").matches) {
      gsap.timeline({ scrollTrigger: { trigger: "[data-analysis-stage]", start: "top top", end: "+=95%", scrub: .75, pin: true, anticipatePin: 1 } })
        .fromTo("[data-signal-line]", { strokeDasharray: 150, strokeDashoffset: 150 }, { strokeDashoffset: 0, duration: .7 }, 0)
        .fromTo("[data-analysis-stage] ." + styles.titlePanel, { x: 54, opacity: .25 }, { x: 0, opacity: 1, duration: .65 }, .16)
        .to("[data-analysis-stage] ." + styles.releaseSignal, { scale: 1.025, duration: .45 }, .35);
    }
  }, { scope: shell });

  const watched = units.filter((unit) => watchedIds.has(unit.id));
  const upcoming = units.filter((unit) => !watchedIds.has(unit.id));
  const titles = [...new Map(units.map((unit) => [unit.titleId, { id: unit.titleId, title: unit.title, kind: unit.titleKind }])).values()];
  const titleTelemetry = titles.map((title) => {
    const titleUnits = units.filter((unit) => unit.titleId === title.id); const seasons = [...new Map(titleUnits.filter((unit) => unit.seasonNumber).map((unit) => [unit.seasonNumber!, { watched: 0, total: 0 }])).entries()];
    for (const unit of titleUnits) { const season = unit.seasonNumber ? seasons.find(([number]) => number === unit.seasonNumber)?.[1] : undefined; if (season) { season.total += 1; season.watched += Number(watchedIds.has(unit.id)); } }
    return { ...title, watched: titleUnits.filter((unit) => watchedIds.has(unit.id)).length, total: titleUnits.length, seasons };
  });
  const seriesTelemetry = titleTelemetry.filter((title) => title.kind === "series").sort((a, b) => a.title.localeCompare(b.title));
  const films = units.filter((unit) => unit.unitKind === "movie"); const episodes = units.filter((unit) => unit.unitKind === "episode");
  const totalPercent = percent(watched.length, units.length);
  const releaseSignal = Array.from({ length: 12 }, (_, index) => {
    const start = Math.floor(index * units.length / 12); const end = Math.floor((index + 1) * units.length / 12);
    const segment = units.slice(start, end); return { total: segment.length, watched: segment.filter((unit) => watchedIds.has(unit.id)).length, index, label: segment[0] ? new Date(`${segment[0].releaseDate}T00:00:00Z`).getUTCFullYear().toString() : "" };
  });
  const completedTitles = titleTelemetry.filter((title) => title.watched === title.total).length;
  const incompleteTitles = titleTelemetry.filter((title) => title.watched > 0 && title.watched < title.total).sort((left, right) => right.watched / right.total - left.watched / left.total).slice(0, 6);
  const mix = [
    { label: "Films", value: films.filter((unit) => watchedIds.has(unit.id)).length, total: films.length, color: "var(--magenta)" },
    { label: "Episodes", value: episodes.filter((unit) => watchedIds.has(unit.id)).length, total: episodes.length, color: "var(--cobalt)" },
    { label: "Specials", value: watched.filter((unit) => unit.unitKind === "special").length, total: units.filter((unit) => unit.unitKind === "special").length, color: "var(--teal)" },
  ];

  async function setWatched(unit: DashboardUnit, value: boolean, offerUndo = true) {
    if (busy.current) return false;
    if (watchedIds.has(unit.id) === value) return true;
    busy.current = true; setSaving(true);
    try {
      const next = new Set(watchedIds);
      if (value) next.add(unit.id);
      else next.delete(unit.id);
      if (account) { setSyncError(null); const supabase = createBrowserClient(); const { error } = value ? await supabase.from("watch_progress").upsert({ user_id: account.id, watch_unit_id: unit.id, status: "watched", position_seconds: 0, watched_at: new Date().toISOString() }, { onConflict: "user_id,watch_unit_id" }) : await supabase.from("watch_progress").delete().eq("user_id", account.id).eq("watch_unit_id", unit.id); if (error) { setSyncError(error.message); return false; } setRemoteWatched((current) => { const updated = new Set(current); if (value) updated.add(unit.id); else updated.delete(unit.id); return updated; }); const activity = { id: crypto.randomUUID(), watchUnitId: unit.id, action: value ? "watched" : "unwatched", occurredAt: new Date().toISOString() } satisfies WatchHistoryEntry; setRemoteHistory((current) => [activity, ...current].slice(0, 5)); }
      resume.clear([unit.id]);
      writeLocalProgress(next);
      if (!account) {
        try { appendLocalWatchHistory([unit.id], value ? "watched" : "unwatched", validIds); }
        catch { setSyncError("Progress was saved, but this device could not store its activity history."); }
      }
      if (offerUndo) setPendingUndo({ unit, restoreWatched: !value, position: resume.positions[unit.id], message: `${unit.title} marked ${value ? "watched" : "unwatched"}.` });
      return true;
    } catch (error) { setSyncError(error instanceof Error ? error.message : "Unable to save progress."); return false; }
    finally { busy.current = false; setSaving(false); }
  }
  async function saveResume(unit: DashboardUnit, seconds: number) {
    if (busy.current) throw new Error("Wait for the current update to finish.");
    busy.current = true; setSaving(true);
    try {
      await resume.save(unit, seconds); setPendingUndo(null);
      if (account) setRemoteHistory((current) => [{ id: crypto.randomUUID(), watchUnitId: unit.id, action: "in_progress", positionSeconds: seconds, occurredAt: new Date().toISOString() } satisfies WatchHistoryEntry, ...current].slice(0, 5));
    }
    finally { busy.current = false; setSaving(false); }
  }
  const dismissUndo = useCallback(() => setPendingUndo(null), []);
  async function undoLastAction() { if (!pendingUndo) return; const action = pendingUndo; setPendingUndo(null); if (await setWatched(action.unit, action.restoreWatched, false) && action.position !== undefined) { try { await saveResume(action.unit, action.position); } catch (error) { setSyncError(error instanceof Error ? error.message : "Unable to restore position."); } } }
  async function mergeProgress() {
    if (!account || busy.current) return; busy.current = true; setMerging(true); setSyncError(null);
    try {
      const merged = new Set([...localWatched, ...remoteWatched]); const missing = [...merged].filter((id) => !remoteWatched.has(id));
      if (missing.length > 0) { const supabase = createBrowserClient(); for (let start = 0; start < missing.length; start += 250) { const batch = missing.slice(start, start + 250); const { error } = await supabase.from("watch_progress").upsert(batch.map((watchUnitId) => ({ user_id: account.id, watch_unit_id: watchUnitId, status: "watched", position_seconds: 0, watched_at: new Date().toISOString() })), { onConflict: "user_id,watch_unit_id" }); if (error) throw new Error(error.message); } }
      await resume.merge(merged);
      setRemoteWatched(merged); writeLocalProgress(merged);
    } catch (error) { setSyncError(error instanceof Error ? error.message : "Unable to merge progress."); }
    finally { busy.current = false; setMerging(false); }
  }

  return <main ref={shell} className={styles.appShell}>
    <CommandNav account={account} />
    <section ref={bootSequence} className={styles.bootSequence} aria-label="J.A.R.V.I.S. initialization sequence">
      <div className={styles.bootGrid} data-boot-grid />
      <div className={styles.bootCopy} data-boot-copy data-boot-reveal><p>J.A.R.V.I.S. / WATCH ORDER PROTOCOL</p><h1>Marvel<br /><span>intelligence.</span></h1><div className={styles.marvelMark}><Image src="/images/avengers-promo.webp" alt="Marvel Studios The Avengers" width={320} height={180} priority /></div><small>Personal viewing archive, synchronized to release sequence.</small></div>
      <div className={styles.bootStatus} data-boot-status data-boot-reveal><span>System state</span><strong>ONLINE</strong><i>{watched.length} / {units.length} units resolved</i></div>
      <ReactorCore progress={totalPercent} />
      <div className={styles.bootFooter} data-boot-status><span>Scroll to enter archive</span><span>{upcoming[0] ? `Next: ${upcoming[0].title}` : "Archive complete"}</span></div>
    </section>
    <div className={styles.dashboardRail} data-dashboard-stage>
      <header className={styles.archiveLead} data-archive-stage><div data-telemetry><p>AVENGERS ARCHIVE / RELEASE SEQUENCE</p><h2>Watch intelligence<br /><span>in motion.</span></h2></div><div className={styles.archiveLeadStatus} data-telemetry><i /><span>Live archive</span><strong>{units.length}</strong><small>units indexed</small></div></header>
      <section className={styles.metricsStage} data-archive-stage aria-label="Archive metrics"><div className={styles.stageHeading} data-telemetry><p>Archive status</p><h2>What the system knows.</h2><span>Completion diagnostics update as you watch.</span></div><div className={styles.metricGrid}>
        <MetricRing className={styles.overallMetric} label="Completion" value={totalPercent} detail={`${watched.length} watched`} color="cyan" />
        <MixMetric className={styles.mixMetric} values={mix} />
        <MetricRing className={styles.titleMetric} label="Titles resolved" value={percent(completedTitles, titles.length)} detail={`${completedTitles} of ${titles.length}`} color="magenta" />
        <article className={`${styles.statusMetric} ${styles.panel}`} data-telemetry><header><p>Current directive</p><span>release order</span></header><strong>{upcoming[0] ? upcoming[0].title : "Archive complete"}</strong><small>{upcoming[0] ? `${label(upcoming[0])} / position ${String(upcoming[0].position).padStart(3, "0")}` : "No units remaining"}</small><div><i /><span>{upcoming.length} units remain</span></div></article>
      </div></section>
      <section className={styles.marvelStage} data-archive-stage data-marvel-stage aria-label="Avengers archive signal"><article className={styles.characterPanel} data-telemetry><Image className={styles.characterImage} data-character-image src="/images/iron-man-avengers.jpg" alt="Iron Man from The Avengers" fill sizes="(max-width: 900px) 100vw, 90vw" /><div className={styles.characterShade} /><div className={styles.characterContent}><p>Avengers signal</p><h2>Iron Man<br /><span>online.</span></h2><small>Start where the archive began, then let the release sequence do the rest.</small><div><i /> Iron Man / release position 001</div></div><span className={styles.characterCoordinate}>A-01 / STARK</span></article></section>
      <section className={styles.analysisStage} data-archive-stage data-analysis-stage aria-label="Release sequence analysis"><div className={styles.stageRail} data-telemetry><p>Sequence analysis</p><h2>Trace the<br />archive.</h2><span>Release coverage reveals which eras remain unexplored.</span><i>Scroll to decode</i></div><div className={styles.insightGrid}>
        <ReleaseSignal bins={releaseSignal} />
        <section className={`${styles.titlePanel} ${styles.panel}`} data-telemetry><header><div><p>Active title diagnostics</p><h2>Continue these stories</h2></div><span>{incompleteTitles.length} in progress</span></header><div className={styles.titleList}>{incompleteTitles.length ? incompleteTitles.map((title) => <a key={title.id} href={`/catalog?status=unwatched&type=episode&title=${encodeURIComponent(title.id)}`}><div><strong>{title.title}</strong><small>{title.kind === "series" ? `${title.seasons.length} seasons` : "film"}</small></div><div className={styles.titleBar}><i style={{ width: `${percent(title.watched, title.total)}%` }} /></div><b>{title.watched}/{title.total}</b></a>) : <p className={styles.emptyState}>Mark a title watched to begin its diagnostic trace.</p>}</div></section>
      </div></section>
      <section className={styles.collectionStage} data-archive-stage aria-label="Series and continuation tracking"><div className={styles.stageHeading} data-telemetry><p>Continuity map</p><h2>Stories are systems.</h2><span>Inspect season-level progress, then keep the sequence moving.</span></div><div className={styles.collectionGrid}>
        <section className={`${styles.seasonMatrix} ${styles.panel}`} data-telemetry><header><div><p>Series matrix</p><h2>Season completion map</h2></div><span>{seriesTelemetry.length} series</span></header><div className={styles.matrixRows}>{seriesTelemetry.map((series) => <article key={series.id}><div><strong>{series.title}</strong><small>{series.watched} / {series.total}</small></div><div className={styles.seasonBlocks}>{series.seasons.sort(([a], [b]) => a - b).map(([number, season]) => <span key={number} className={styles[`season${progressClass(season.watched, season.total)}`]} title={`Season ${number}: ${season.watched} of ${season.total} watched`}>S{number}<b>{season.watched}/{season.total}</b></span>)}</div></article>)}</div></section>
        <section className={`${styles.queuePanel} ${styles.panel}`} data-telemetry><header><div><p>Continuation queue</p><h2>Next in release order</h2></div><a href="/catalog?status=unwatched">Open remaining</a></header>{upcoming[0] && <button className={styles.priorityAction} type="button" disabled={saving || merging} onClick={() => void setWatched(upcoming[0], true)}><Check size={16} /> Complete next</button>}<ol>{upcoming.slice(0, 5).map((unit) => <li key={unit.id}><span>{String(unit.position).padStart(3, "0")}</span><div><strong>{unit.title}</strong><small>{label(unit)} · {formatDate(unit.releaseDate)}</small><ResumeControl unit={unit} seconds={resume.positions[unit.id]} disabled={saving} onSave={saveResume} /></div><button type="button" disabled={saving || merging} onClick={() => void setWatched(unit, true)} aria-label={`Mark ${unit.title} watched`}><Check size={15} /></button></li>)}</ol></section>
      </div></section>
      <section className={`${styles.resumePanel} ${styles.panel}`} aria-label="Continue watching"><header><h2>Continue watching</h2>{account && resume.hasLocalPositions && <button type="button" disabled={merging || saving} onClick={() => void mergeProgress()}>{merging ? "Merging…" : "Merge device bookmarks"}</button>}</header>{units.filter((unit) => Object.hasOwn(resume.positions, unit.id)).map((unit) => <article key={unit.id}><strong>{unit.title}</strong><small> · {label(unit)} · Stopped at {formatResumePosition(resume.positions[unit.id])}</small><ResumeControl unit={unit} seconds={resume.positions[unit.id]} disabled={saving} onSave={saveResume} /><button type="button" disabled={saving || merging} onClick={() => void setWatched(unit, true)}>Mark watched</button></article>)}{Object.keys(resume.positions).length === 0 && <p>Save a position in the catalog to pick up where you stopped.</p>}</section>
      <AccountPanel account={account} local={localWatched} remote={remoteWatched} error={syncError} merging={merging} onMerge={mergeProgress} />
      {recentHistory.length > 0 && <section className={styles.recent} data-telemetry><header><p>Recent activity</p><a href="/history">View complete history</a></header>{recentHistory.map((entry) => { const unit = units.find((candidate) => candidate.id === entry.watchUnitId); return unit ? <article key={entry.id}>{entry.action === "watched" ? <Check size={14} /> : <RotateCcw size={14} />}<div><strong>{unit.title}</strong><small>{label(unit)} · {entry.action === "in_progress" ? `Stopped at ${formatResumePosition(entry.positionSeconds ?? 0)}` : entry.action} · {formatActivityTime(entry.occurredAt)}</small></div></article> : null; })}</section>}
    </div>
    {pendingUndo && <WatchUndoToast message={pendingUndo.message} saving={saving} onUndo={undoLastAction} onDismiss={dismissUndo} />}
  </main>;
}

function CommandNav({ account }: { account: Account | null }) { return <header className={styles.commandNav}><a href="/dashboard" className={styles.wordmark}>MCU <span>Watch Order</span></a><nav><a href="/dashboard" aria-current="page">Dashboard</a><a href="/catalog">Catalog</a><a href="/history">History</a></nav><div className={styles.navActions}><SoundToggle className={styles.soundButton} />{account ? <form action="/auth/signout" method="post"><button className={styles.accountButton} type="submit"><UserRound size={16} /><span>{account.email}</span></button></form> : <a className={styles.syncLink} href="/login"><Cloud size={16} /> Sync</a>}</div></header>; }
function ReactorCore({ progress }: { progress: number }) { return <div className={styles.reactorAssembly} data-boot-core aria-label={`${progress}% archive completion`}><div className={styles.reactorOrbit} data-boot-orbit><i /><i /><i /></div><div className={styles.reactorHalo} /><div className={styles.reactorCore}><div><strong>{progress}%</strong><span>resolved</span></div></div><span className={styles.reactorCaption}>ARC // {String(progress).padStart(2, "0")}</span></div>; }
function ReleaseSignal({ bins }: { bins: { total: number; watched: number; index: number; label: string }[] }) { const points = bins.map((bin, index) => `${index * 100 / (bins.length - 1)},${88 - percent(bin.watched, bin.total) * .72}`).join(" "); const area = `0,100 ${points} 100,100`; return <article className={`${styles.releaseSignal} ${styles.panel}`} data-telemetry><header><div><p>Release completion</p><h2>Sequence coverage</h2></div><span>12 release eras</span></header><div className={styles.areaChart}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Completion by release era"><defs><linearGradient id="coverage-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#24d7ff" stopOpacity=".46" /><stop offset="1" stopColor="#24d7ff" stopOpacity="0" /></linearGradient></defs><path d={`M ${area.replaceAll(" ", " L ")} Z`} fill="url(#coverage-fill)" /><polyline data-signal-line points={points} fill="none" stroke="#24d7ff" strokeWidth="1.4" vectorEffect="non-scaling-stroke" /></svg><div className={styles.chartColumns}>{bins.map((bin) => <i key={bin.index} style={{ height: `${Math.max(4, percent(bin.watched, bin.total))}%` }} />)}</div></div><footer>{bins.map((bin) => <span key={bin.index}>{bin.label}</span>)}</footer></article>; }
function MetricRing({ className, label, value, detail, color }: { className: string; label: string; value: number; detail: string; color: "cyan" | "magenta" }) { return <article className={`${className} ${styles.panel}`} data-telemetry><header><p>{label}</p><span className={styles.metricReadout}>live</span></header><div className={`${styles.ring} ${styles[color]}`} style={{ "--value": `${value * 3.6}deg` } as React.CSSProperties}><div><strong>{value}%</strong><span>{detail}</span></div></div><footer className={styles.metricFooter}><i /><span>Archive signal stable</span></footer></article>; }
function MixMetric({ className, values }: { className: string; values: { label: string; value: number; total: number; color: string }[] }) { const total = values.reduce((sum, entry) => sum + entry.total, 0); const gradient = values.reduce<{ segments: string[]; offset: number }>((state, entry) => { const share = entry.total / total * 100; return { segments: [...state.segments, `${entry.color} ${state.offset}% ${state.offset + share}%`], offset: state.offset + share }; }, { segments: [], offset: 0 }).segments.join(", "); return <article className={`${className} ${styles.panel}`} data-telemetry><header><p>Archive mix</p><span>by watch unit</span></header><div className={styles.mixBody}><div className={styles.mixRing} style={{ background: `conic-gradient(${gradient})` }}><span>{total}</span></div><div>{values.map((entry) => <p key={entry.label}><i style={{ background: entry.color }} />{entry.label}<b>{entry.value}/{entry.total}</b></p>)}</div></div><footer className={styles.metricFooter}><i /><span>Media allocation</span></footer></article>; }
function AccountPanel({ account, local, remote, error, merging, onMerge }: { account: Account | null; local: Set<string>; remote: Set<string>; error: string | null; merging: boolean; onMerge: () => Promise<void> }) { const pending = account && !setsEqual(local, remote); return <section className={styles.syncPanel} data-telemetry><div><p>Account channel</p><strong>{account ? pending ? "Local progress waiting to merge" : "Cloud progress synchronized" : "Local storage active"}</strong><span>{account ? `${local.size} local / ${remote.size} account marks` : "Sync only when you need another device."}</span>{error && <em>{error}</em>}</div>{account && pending ? <button type="button" onClick={() => void onMerge()} disabled={merging}><Cloud size={16} /> {merging ? "Merging" : "Merge progress"}</button> : !account ? <a href="/login"><Cloud size={16} /> Connect</a> : <Check size={18} />}</section>; }
function percent(value: number, total: number) { return total ? Math.round(value / total * 100) : 0; }
function progressClass(watched: number, total: number) { return watched === 0 ? "Empty" : watched === total ? "Complete" : "Partial"; }
function label(unit: DashboardUnit) { return unit.unitKind === "episode" ? `S${unit.seasonNumber} E${unit.episodeNumber}${unit.episodeTitle ? ` · ${unit.episodeTitle}` : ""}` : unit.unitKind; }
function formatDate(value: string) { return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
function formatActivityTime(value: string) { return new Intl.DateTimeFormat("en", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(value)); }
function subscribe(onChange: () => void) { window.addEventListener("storage", onChange); window.addEventListener(LOCAL_PROGRESS_EVENT, onChange); window.addEventListener(LOCAL_WATCH_HISTORY_EVENT, onChange); return () => { window.removeEventListener("storage", onChange); window.removeEventListener(LOCAL_PROGRESS_EVENT, onChange); window.removeEventListener(LOCAL_WATCH_HISTORY_EVENT, onChange); }; }
function snapshot() { return window.localStorage.getItem(LOCAL_PROGRESS_KEY) ?? ""; }
function historySnapshot() { return window.localStorage.getItem(LOCAL_WATCH_HISTORY_KEY) ?? ""; }
function serverSnapshot() { return ""; }
function setsEqual(left: Set<string>, right: Set<string>) { return left.size === right.size && [...left].every((id) => right.has(id)); }
