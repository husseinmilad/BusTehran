"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowDownUp, ArrowLeft, ArrowLeftRight, Bookmark, BusFront, Check, ChevronLeft, CircleHelp,
  Clock3, Compass, Crosshair, Download, ExternalLink, Footprints, Heart, House, Info, Layers3,
  LocateFixed, MapPin, MapPinned, Navigation, Route, Search, Share2, ShieldCheck, Sparkles,
  Smartphone, Ticket, Trash2, X, Zap, type LucideIcon,
} from "lucide-react";
import TransitMap from "./transit-map";
import { lineTypeNames, persianNumber, shortLineName, type FavoriteRoute, type Journey, type LineDetail, type LineFilter, type Station, type TransitLine } from "@/lib/transit-types";

type Section = "home" | "lines" | "nearby" | "favorites" | "about";
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const typeOptions: { value: LineFilter; label: string }[] = [
  { value: "all", label: "همه خطوط" }, { value: "brt", label: "تندرو BRT" },
  { value: "city", label: "شهری" }, { value: "feeder", label: "مکمل" },
  { value: "night", label: "شبانه" }, { value: "special", label: "ویژه" },
];
const norm = (text: string) => text.toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[۰-۹]/g, c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, c => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[\u200c\u200d]/g, " ").replace(/\s+/g, " ").trim();
const p = persianNumber;

function LineBadge({ id, color, compact = false }: { id: number; color: string; compact?: boolean }) {
  const brt = id >= 101 && id <= 110;
  return <span className={`line-badge ${compact ? "line-badge-compact" : ""}`} style={{ "--badge-color": color } as CSSProperties}>
    <span>{p(brt ? id - 100 : id)}</span>{!compact && <small>{brt ? "BRT" : "خط"}</small>}
  </span>;
}

function StationPicker({ label, placeholder, text, station, onText, onSelect, variant }: {
  label: string; placeholder: string; text: string; station: Station | null;
  onText: (text: string) => void; onSelect: (station: Station) => void; variant: "origin" | "destination";
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Station[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/stations?q=${encodeURIComponent(text)}&limit=12`, { signal: controller.signal })
        .then(res => res.json()).then(data => setResults(data.stations || []))
        .catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text, open]);
  const pick = (item: Station) => { onSelect(item); setOpen(false); };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") setOpen(false);
    if (event.key === "Enter" && open && results.length) { event.preventDefault(); pick(results[0]); }
  };
  return <div className={`picker-wrap ${open ? "picker-open" : ""}`}>
    <label className="picker-label" htmlFor={`station-${variant}`}>{label}</label>
    <div className="picker-field">
      <span className={`station-dot ${variant}`}><span /></span>
      <input id={`station-${variant}`} value={text} autoComplete="off" role="combobox" aria-expanded={open} aria-autocomplete="list" placeholder={placeholder}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 160)} onKeyDown={onKey}
        onChange={event => { onText(event.target.value); setOpen(true); }} />
      {station && <Check className="picker-check" size={16} />}
    </div>
    {open && <div className="station-dropdown" role="listbox">
      <div className="dropdown-title">{text ? "ایستگاه‌های پیشنهادی" : "ایستگاه‌های پرجست‌وجو"}</div>
      {loading && <div className="dropdown-empty">در حال جست‌وجو...</div>}
      {!loading && !results.length && <div className="dropdown-empty">ایستگاهی پیدا نشد.</div>}
      {!loading && results.map(item => <button type="button" role="option" aria-selected={station?.id === item.id} key={item.id} className="station-option" onMouseDown={event => event.preventDefault()} onClick={() => pick(item)}>
        <span className="station-option-icon"><MapPin size={15} /></span><span><strong>{item.name}</strong><small>کد {p(item.id)} · خطوط {item.lines.slice(0, 4).map(p).join("، ")}{item.lines.length > 4 ? " و..." : ""}</small></span><ChevronLeft size={15} />
      </button>)}
    </div>}
  </div>;
}

function SectionTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="section-title"><div>{eyebrow && <span className="section-eyebrow">{eyebrow}</span>}<h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>;
}

function NavButton({ icon: Icon, label, active, onClick, badge }: { icon: LucideIcon; label: string; active?: boolean; onClick: () => void; badge?: string }) {
  return <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick} type="button"><Icon size={19} strokeWidth={active ? 2.3 : 1.8} /><span>{label}</span>{badge && <small>{badge}</small>}</button>;
}

export default function TransitApp({ lines, initialLine, stationCount }: { lines: TransitLine[]; initialLine: LineDetail | null; stationCount: number }) {
  const [section, setSection] = useState<Section>("home");
  const [origin, setOrigin] = useState<Station | null>(null);
  const [destination, setDestination] = useState<Station | null>(null);
  const [originText, setOriginText] = useState("");
  const [destinationText, setDestinationText] = useState("");
  const [filter, setFilter] = useState<LineFilter>("all");
  const [journey, setJourney] = useState<Journey | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState("");
  const [selectedLine, setSelectedLine] = useState<LineDetail | null>(initialLine);
  const [lineFilter, setLineFilter] = useState<LineFilter>("all");
  const [lineQuery, setLineQuery] = useState("");
  const [reverse, setReverse] = useState(false);
  const [highlight, setHighlight] = useState<Station | null>(null);
  const [nearby, setNearby] = useState<Station[]>([]);
  const [locating, setLocating] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteRoute[]>([]);
  const [toast, setToast] = useState("");
  const [date, setDate] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [globalStations, setGlobalStations] = useState<Station[]>([]);

  const flash = useCallback((message: string) => { setToast(message); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);
  const refreshFavorites = useCallback(async () => {
    try { const response = await fetch("/api/favorites", { cache: "no-store" }); const data = await response.json(); if (response.ok) setFavorites(data.favorites || []); }
    catch { /* favorites remain available when connection returns */ }
  }, []);
  useEffect(() => {
    setDate(new Intl.DateTimeFormat("fa-IR", { weekday: "long", day: "numeric", month: "long" }).format(new Date()));
    void refreshFavorites();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const handleInstall = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPrompt); };
    window.addEventListener("beforeinstallprompt", handleInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleInstall);
  }, [refreshFavorites]);
  useEffect(() => {
    if (!searchOpen) return;
    const controller = new AbortController();
    const timer = setTimeout(() => { fetch(`/api/stations?q=${encodeURIComponent(globalQuery)}&limit=8`, { signal: controller.signal }).then(r => r.json()).then(data => setGlobalStations(data.stations || [])).catch(() => {}); }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [searchOpen, globalQuery]);
  useEffect(() => {
    const handler = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if (event.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  }, []);

  const counts = useMemo(() => ({ city: lines.filter(l => l.type === "city").length, feeder: lines.filter(l => l.type === "feeder").length, brt: lines.filter(l => l.id >= 101 && l.id <= 110).length }), [lines]);
  const visibleLines = useMemo(() => {
    const q = norm(lineQuery);
    return lines.filter(line => (lineFilter === "all" || line.type === lineFilter) && (!q || norm(`${line.id} ${line.from} ${line.to} ${lineTypeNames[line.type]} ${line.id >= 101 && line.id <= 110 ? line.id - 100 : ""}`).includes(q)));
  }, [lines, lineFilter, lineQuery]);
  const globalLines = useMemo(() => {
    const q = norm(globalQuery); if (!q) return lines.filter(l => [101, 107, 105].includes(l.id));
    return lines.filter(l => norm(`${l.id} ${l.from} ${l.to} ${l.id >= 101 && l.id <= 110 ? l.id - 100 : ""}`).includes(q)).slice(0, 5);
  }, [globalQuery, lines]);

  const scrollTo = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  const goHome = () => { setSection("home"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const goPlanner = () => { setSection("home"); scrollTo("planner"); };
  const openLine = async (id: number, navigate = true) => {
    if (navigate) { setSection("lines"); window.scrollTo({ top: 0, behavior: "smooth" }); }
    setReverse(false); setHighlight(null);
    if (selectedLine?.id === id) return;
    try { const response = await fetch(`/api/lines?id=${id}`); const data = await response.json(); if (!response.ok) throw new Error(); setSelectedLine(data.line); }
    catch { flash("دریافت اطلاعات خط ممکن نبود."); }
  };
  const browse = (category: LineFilter) => {
    setLineFilter(category); setLineQuery(""); setSection("lines"); window.scrollTo({ top: 0, behavior: "smooth" });
    const first = lines.find(line => category === "all" || line.type === category);
    if (first) void openLine(first.id, false);
  };
  const locate = (forOrigin = false) => {
    if (!navigator.geolocation) { flash("موقعیت‌یابی در این مرورگر پشتیبانی نمی‌شود."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const { latitude, longitude } = position.coords;
        const response = await fetch(`/api/stations?lat=${latitude}&lng=${longitude}&limit=18`);
        const data = await response.json(); const found: Station[] = data.stations || [];
        if (!found.length) { flash("ایستگاهی در محدودهٔ داده‌های تهران پیدا نشد."); return; }
        setNearby(found);
        if (forOrigin) { setOrigin(found[0]); setOriginText(found[0].name); setJourney(null); flash(`نزدیک‌ترین ایستگاه: ${found[0].name}`); }
        else { setSection("nearby"); window.scrollTo({ top: 0, behavior: "smooth" }); }
      } catch { flash("دریافت ایستگاه‌های نزدیک ممکن نبود."); }
      finally { setLocating(false); }
    }, () => { setLocating(false); flash("برای پیدا کردن ایستگاه‌های نزدیک، دسترسی موقعیت مکانی را فعال کنید."); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };
  const findRoute = async (from = origin, to = destination, selectedFilter = filter) => {
    setPlanError("");
    if (!from || !to) { setPlanError("مبدأ و مقصد را از میان ایستگاه‌های پیشنهادی انتخاب کنید."); return; }
    if (from.id === to.id) { setPlanError("مبدأ و مقصد نمی‌توانند یکسان باشند."); return; }
    setPlanning(true);
    try {
      const response = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ originId: from.id, destinationId: to.id, filter: selectedFilter }) });
      const data = await response.json();
      if (!response.ok) { setJourney(null); setPlanError(data.error || "مسیر پیدا نشد."); setSection("home"); scrollTo("planner"); return; }
      setJourney(data.journey); setSection("home"); scrollTo("journey-result");
    } catch { setPlanError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPlanning(false); }
  };
  const saveJourney = async () => {
    if (!journey) return;
    const existing = favorites.find(item => item.originId === journey.origin.id && item.destinationId === journey.destination.id);
    try {
      const response = existing ? await fetch(`/api/favorites?id=${existing.id}`, { method: "DELETE" }) : await fetch("/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ originId: journey.origin.id, destinationId: journey.destination.id }) });
      if (!response.ok) throw new Error();
      await refreshFavorites(); flash(existing ? "مسیر از علاقه‌مندی‌ها حذف شد." : "مسیر به علاقه‌مندی‌ها اضافه شد.");
    } catch { flash("ذخیرهٔ مسیر ممکن نبود. دوباره تلاش کنید."); }
  };
  const deleteFavorite = async (id: number) => {
    try { const response = await fetch(`/api/favorites?id=${id}`, { method: "DELETE" }); if (!response.ok) throw new Error(); await refreshFavorites(); flash("مسیر حذف شد."); } catch { flash("حذف مسیر ممکن نبود."); }
  };
  const viewFavorite = async (item: FavoriteRoute) => {
    try {
      const [a, b] = await Promise.all([fetch(`/api/stations?id=${item.originId}`), fetch(`/api/stations?id=${item.destinationId}`)]);
      const [aData, bData] = await Promise.all([a.json(), b.json()]);
      const from = aData.station as Station | undefined, to = bData.station as Station | undefined;
      if (!from || !to) throw new Error();
      setOrigin(from); setDestination(to); setOriginText(from.name); setDestinationText(to.name); setFilter("all");
      await findRoute(from, to, "all");
    } catch { flash("بارگذاری مسیر ممکن نبود."); }
  };
  const shareJourney = async () => {
    if (!journey) return;
    const text = `مسیر ${journey.origin.name} به ${journey.destination.name} با تهران‌رو: ${journey.segments.filter(s => s.type === "bus").map(s => shortLineName(s.line!)).join("، ")} · زمان تقریبی ${p(journey.minutes)} دقیقه`;
    const url = new URL(window.location.origin + "/");
    url.search = new URLSearchParams({ from: journey.origin.id, to: journey.destination.id, mode: filter }).toString();
    try { if (navigator.share) await navigator.share({ title: "مسیر من در تهران‌رو", text, url: url.toString() }); else { await navigator.clipboard.writeText(`${text}\n${url.toString()}`); flash("لینک و جزئیات مسیر کپی شد."); } } catch { /* share was dismissed */ }
  };
  const install = async () => {
    if (installPrompt) { await installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null); }
    else flash("در منوی مرورگر، «افزودن به صفحه اصلی» یا «Install app» را انتخاب کنید.");
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromId = params.get("from"), toId = params.get("to"), requestedMode = params.get("mode");
    if (!fromId || !toId || !/^\d{1,12}$/.test(fromId) || !/^\d{1,12}$/.test(toId)) return;
    const mode: LineFilter = typeOptions.find(option => option.value === requestedMode)?.value || "all";
    let cancelled = false;
    Promise.all([fetch(`/api/stations?id=${fromId}`), fetch(`/api/stations?id=${toId}`)])
      .then(async ([a, b]) => { if (!a.ok || !b.ok) throw new Error(); return Promise.all([a.json(), b.json()]); })
      .then(([a, b]) => {
        if (cancelled || !a.station || !b.station) return;
        setOrigin(a.station); setOriginText(a.station.name); setDestination(b.station); setDestinationText(b.station.name); setFilter(mode);
        void findRoute(a.station, b.station, mode);
      }).catch(() => { if (!cancelled) flash("لینک مسیر معتبر نیست یا ایستگاه پیدا نشد."); });
    return () => { cancelled = true; };
    // A shared link is read once on initial launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isSaved = journey && favorites.some(item => item.originId === journey.origin.id && item.destinationId === journey.destination.id);
  const popularLines = [101, 107, 105, 110].map(id => lines.find(line => line.id === id)).filter((line): line is TransitLine => Boolean(line));
  const sectionNames: Record<Section, string> = { home: "خانه", lines: "خطوط اتوبوس", nearby: "ایستگاه‌های نزدیک", favorites: "مسیرهای من", about: "راهنما و منابع" };

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" type="button" onClick={goHome} aria-label="صفحه اصلی تهران‌رو"><span className="brand-icon"><BusFront size={27} strokeWidth={2.2} /></span><span className="brand-copy"><strong>تهران‌رو<span>.</span></strong><small>همراه مسیرهای شهری</small></span></button>
      <div className="sidebar-label">منوی اصلی</div>
      <nav className="sidebar-nav" aria-label="منوی اصلی">
        <NavButton icon={House} label="صفحه اصلی" active={section === "home"} onClick={goHome} />
        <NavButton icon={Route} label="مسیریابی" onClick={goPlanner} />
        <NavButton icon={BusFront} label="خطوط اتوبوس" active={section === "lines"} onClick={() => browse("all")} />
        <NavButton icon={MapPinned} label="ایستگاه‌های نزدیک" active={section === "nearby"} onClick={() => { setSection("nearby"); window.scrollTo(0, 0); }} />
        <NavButton icon={Bookmark} label="مسیرهای من" active={section === "favorites"} onClick={() => { setSection("favorites"); window.scrollTo(0, 0); }} badge={favorites.length ? p(favorites.length) : undefined} />
      </nav>
      <div className="sidebar-divider" />
      <div className="sidebar-label">بیشتر بدانید</div>
      <nav className="sidebar-nav"><NavButton icon={CircleHelp} label="راهنما و منابع" active={section === "about"} onClick={() => { setSection("about"); window.scrollTo(0, 0); }} /></nav>
      <div className="sidebar-bottom"><div className="sidebar-promo"><div className="promo-icon"><Smartphone size={21} /></div><strong>تهران‌رو همیشه همراهت</strong><p>وب‌اپ را به صفحه اصلی موبایلت اضافه کن.</p><button type="button" onClick={install}>نصب روی گوشی <ArrowLeft size={15} /></button><span className="promo-decoration" /></div><div className="sidebar-caption"><span className="online-dot" /> ساخته‌شده برای سفرهای بهتر</div></div>
    </aside>

    <main className="app-main">
      <header className="topbar">
        <div className="topbar-title"><span className="mobile-brand"><BusFront size={21} /></span><div><span className="breadcrumb">تهران‌رو <ChevronLeft size={12} /> {sectionNames[section]}</span><strong>{sectionNames[section]}</strong></div></div>
        <div className="topbar-actions"><button className="header-search" type="button" onClick={() => { setGlobalQuery(""); setSearchOpen(true); }}><Search size={18} /><span>جست‌وجوی ایستگاه یا خط...</span><kbd>⌘ K</kbd></button><div className="topbar-separator" /><button className="city-chip" type="button" onClick={() => { setSection("about"); window.scrollTo(0, 0); }}><span className="city-pin"><MapPin size={16} /></span><span><small>شهر شما</small><strong>تهران</strong></span><ChevronLeft size={14} /></button></div>
      </header>

      <div className="content-wrap">
        {section === "home" && <>
          <div className="welcome-row"><div><h1>سلام! کجا می‌خوای بری؟ <span>👋</span></h1><p>با هم، مسیرهای تهران رو ساده‌تر پیدا می‌کنیم.</p></div><div className="date-chip"><span className="date-dot" /> {date || "تهران، ایران"}</div></div>
          <section className="hero-banner"><div className="hero-content"><div className="hero-kicker"><Sparkles size={14} /> شهر رو جور دیگه‌ای ببین</div><h2>تهران، با تو <span>نزدیک‌تره!</span></h2><p>از ایستگاه نزدیکت تا هر گوشه شهر،<br />با خیال راحت هم‌مسیرت هستیم.</p><button type="button" onClick={goPlanner}>بزن بریم <ArrowLeft size={16} /></button></div><span className="hero-label"><span /> همراه سفرهای هر روزت</span></section>

          <div className="planner-grid">
            <section className="surface planner-card" id="planner">
              <div className="card-heading"><div className="heading-icon mint"><Route size={20} /></div><div><h2>مسیریابی اتوبوس</h2><p>مبدأ و مقصدت رو انتخاب کن</p></div><span className="heading-sparkle"><Sparkles size={17} /></span></div>
              <form onSubmit={(event: FormEvent) => { event.preventDefault(); void findRoute(); }}>
                <div className="trip-fields"><div className="trip-line" />
                  <StationPicker label="مبدأ" placeholder="از کجا حرکت می‌کنی؟" text={originText} station={origin} variant="origin" onText={value => { setOriginText(value); setOrigin(null); setJourney(null); }} onSelect={value => { setOrigin(value); setOriginText(value.name); setPlanError(""); }} />
                  <StationPicker label="مقصد" placeholder="دوست داری کجا بری؟" text={destinationText} station={destination} variant="destination" onText={value => { setDestinationText(value); setDestination(null); setJourney(null); }} onSelect={value => { setDestination(value); setDestinationText(value.name); setPlanError(""); }} />
                  <button className="swap-button" type="button" title="جابجایی مبدأ و مقصد" aria-label="جابجایی مبدأ و مقصد" onClick={() => { setOrigin(destination); setDestination(origin); setOriginText(destinationText); setDestinationText(originText); setJourney(null); setPlanError(""); }}><ArrowDownUp size={18} /></button>
                </div>
                <div className="planner-options"><span>نوع اتوبوس</span><button type="button" onClick={() => locate(true)} disabled={locating}><LocateFixed size={14} /> {locating ? "در حال مکان‌یابی..." : "موقعیت من"}</button></div>
                <div className="filter-pills planner-pills">{typeOptions.map(option => <button key={option.value} type="button" className={filter === option.value ? "selected" : ""} onClick={() => { setFilter(option.value); setJourney(null); }}>{option.label}</button>)}</div>
                {planError && <div className="form-error"><Info size={15} /> {planError}</div>}
                <button type="submit" className="primary-button" disabled={planning}>{planning ? "در حال پیدا کردن مسیر..." : <><Search size={18} /> پیدا کردن مسیر <ArrowLeft size={17} /></>}</button>
              </form>
            </section>

            <section className="surface map-card"><div className="card-heading map-heading"><div className="heading-icon peach"><MapPinned size={20} /></div><div><h2>نقشه مسیرها</h2><p>یک نگاه به مسیرت بنداز</p></div><button type="button" className="text-action" onClick={() => browse("all")}>نمایش همه <ChevronLeft size={15} /></button></div>
              <TransitMap line={selectedLine} journey={journey} onLocate={() => locate(false)} />
              <div className="map-card-footer"><span><span className="map-legend" style={{ background: journey ? "#118b75" : selectedLine?.color }} />{journey ? "مسیر انتخاب‌شده" : selectedLine ? `${shortLineName(selectedLine.id)} · ${selectedLine.from} تا ${selectedLine.to}` : "خطوط تهران"}</span><small>نمایش شماتیک</small></div>
            </section>
          </div>

          {journey && <section className="surface journey-result" id="journey-result"><div className="journey-heading"><div><span className="journey-kicker"><Sparkles size={14} /> مسیر پیشنهادی تو</span><h2>{journey.origin.name} <ArrowLeft size={18} /> {journey.destination.name}</h2><p>زمان و مسیر پیاده‌روی تقریبی هستند؛ زمان رسیدن زنده در دسترس نیست.</p></div><div className="journey-time"><strong>{p(journey.minutes)}</strong><span>دقیقه<br />تقریبی</span></div></div>
            <div className="journey-meta"><span><BusFront size={16} /> {p(journey.segments.filter(s => s.type === "bus").length)} اتوبوس</span><span><ArrowLeftRight size={16} /> {journey.transfers ? `${p(journey.transfers)} تعویض خط` : "بدون تعویض خط"}</span><span><MapPin size={16} /> {p(journey.segments.reduce((sum, item) => sum + item.stopCount, 0))} ایستگاه</span></div>
            <div className="journey-segments">{journey.segments.map((segment, index) => <div className="journey-segment" key={`${segment.from.id}-${segment.to.id}-${index}`}><div className={`segment-icon ${segment.type}`} style={segment.type === "bus" ? { background: segment.color } : undefined}>{segment.type === "walk" ? <Footprints size={18} /> : <BusFront size={18} />}</div><div className="segment-main"><strong>{segment.type === "walk" ? "پیاده‌روی تا ایستگاه بعدی" : `${shortLineName(segment.line!)} · ${lineTypeNames[segment.lineType!]}`}</strong><p>{segment.from.name} <ArrowLeft size={13} /> {segment.to.name}</p>{segment.type === "bus" ? <details><summary>{p(segment.stopCount)} ایستگاه در مسیر</summary><div className="segment-stop-list">{segment.stops.map((stop, stopIndex) => <span key={`${stop.id}-${stopIndex}`}>{stop.name}</span>)}</div></details> : <small>حدود {p(segment.distance || 0)} متر فاصله هوایی</small>}</div><span className="segment-time">{p(Math.round(segment.minutes))} دقیقه</span></div>)}</div>
            <div className="journey-actions"><button type="button" className={isSaved ? "saved" : ""} onClick={() => void saveJourney()}><Heart size={17} fill={isSaved ? "currentColor" : "none"} /> {isSaved ? "ذخیره شده" : "ذخیره مسیر"}</button><button type="button" onClick={() => void shareJourney()}><Share2 size={17} /> اشتراک‌گذاری</button></div></section>}

          <div className="quick-section"><SectionTitle title="دسترسی سریع" description="هر چیزی که برای سفرت نیاز داری" action={<button type="button" className="text-action" onClick={() => browse("all")}>همه خطوط <ChevronLeft size={16} /></button>} />
            <div className="quick-grid">
              <button type="button" className="quick-card" onClick={() => browse("brt")}><span className="quick-icon quick-green"><Zap size={21} /></span><span><strong>اتوبوس تندرو</strong><small>{p(counts.brt)} خط اصلی BRT</small></span><ChevronLeft size={17} /></button>
              <button type="button" className="quick-card" onClick={() => browse("city")}><span className="quick-icon quick-orange"><BusFront size={21} /></span><span><strong>اتوبوس شهری</strong><small>{p(counts.city)} خط شرکت واحد</small></span><ChevronLeft size={17} /></button>
              <button type="button" className="quick-card" onClick={() => browse("feeder")}><span className="quick-icon quick-purple"><Layers3 size={21} /></span><span><strong>خطوط مکمل</strong><small>{p(counts.feeder)} خط محلی</small></span><ChevronLeft size={17} /></button>
              <button type="button" className="quick-card" onClick={() => { setSection("nearby"); window.scrollTo(0, 0); }}><span className="quick-icon quick-blue"><Crosshair size={21} /></span><span><strong>نزدیک من</strong><small>ایستگاه‌های اطراف</small></span><ChevronLeft size={17} /></button>
            </div>
          </div>

          <section className="popular-section"><SectionTitle title="خطوط پرکاربرد" description="مسیرهای آشنای شهر رو سریع‌تر پیدا کن" action={<button type="button" className="text-action" onClick={() => browse("all")}>مشاهده همه <ChevronLeft size={16} /></button>} /><div className="popular-grid">{popularLines.map(line => <button type="button" className="popular-line" key={line.id} onClick={() => void openLine(line.id)}><LineBadge id={line.id} color={line.color} /><span className="popular-line-copy"><strong>{line.from} <ArrowLeft size={14} /> {line.to}</strong><small>{lineTypeNames[line.type]} <i /> {p(line.stopCount)} ایستگاه</small></span><span className="line-arrow"><ChevronLeft size={18} /></span></button>)}</div></section>
          <div className="home-footnote"><Info size={15} /> داده‌ها از منابع مشارکتی هستند و ممکن است تغییر کرده باشند. <button type="button" onClick={() => setSection("about")}>درباره داده‌ها</button></div>
        </>}

        {section === "lines" && <div className="inner-view"><SectionTitle eyebrow="شبکه اتوبوسرانی تهران" title="خطوط اتوبوس" description={`بین ${p(lines.length)} خط شهری، تندرو و مکمل جست‌وجو کن.`} /><div className="explorer-grid"><section className="surface lines-panel"><div className="line-search"><Search size={18} /><input value={lineQuery} onChange={event => setLineQuery(event.target.value)} placeholder="شماره خط یا نام ایستگاه..." aria-label="جست‌وجوی خط" />{lineQuery && <button type="button" aria-label="پاک کردن جست‌وجو" onClick={() => setLineQuery("")}><X size={16} /></button>}</div><div className="filter-pills explorer-filters">{typeOptions.map(option => <button type="button" key={option.value} onClick={() => setLineFilter(option.value)} className={lineFilter === option.value ? "selected" : ""}>{option.label}</button>)}</div><div className="list-heading"><strong>لیست خطوط</strong><span>{p(visibleLines.length)} خط</span></div><div className="line-list">{!visibleLines.length && <div className="empty-small">خطی با این مشخصات پیدا نشد.</div>}{visibleLines.map(line => <button type="button" className={`line-list-item ${selectedLine?.id === line.id ? "active" : ""}`} key={line.id} onClick={() => void openLine(line.id, false)}><LineBadge id={line.id} color={line.color} compact /><span><strong>{line.from}</strong><small>به {line.to}</small><em>{lineTypeNames[line.type]} · {p(line.stopCount)} ایستگاه</em></span><ChevronLeft size={17} /></button>)}</div></section>
            <section className="surface line-detail">{selectedLine ? <><div className="detail-heading"><div><div className="detail-type"><span style={{ background: selectedLine.color }} /> {lineTypeNames[selectedLine.type]} · کد خط {p(selectedLine.id)}</div><h3>{shortLineName(selectedLine.id)}</h3><p>{selectedLine.from} <ArrowLeft size={15} /> {selectedLine.to}</p></div><LineBadge id={selectedLine.id} color={selectedLine.color} /></div><TransitMap line={selectedLine} reverse={reverse} highlight={highlight} /><div className="detail-stops-heading"><div><h3>ایستگاه‌های مسیر</h3><p>برای دیدن موقعیت، روی ایستگاه بزن</p></div><div className="direction-toggle"><button type="button" className={!reverse ? "selected" : ""} onClick={() => { setReverse(false); setHighlight(null); }}>رفت</button><button type="button" disabled={!selectedLine.reverseStations.length} className={reverse ? "selected" : ""} onClick={() => { setReverse(true); setHighlight(null); }}>برگشت</button></div></div><div className="stops-list">{(reverse && selectedLine.reverseStations.length ? selectedLine.reverseStations : selectedLine.stations).map((stop, index) => <button type="button" key={`${stop.id}-${index}`} className={highlight?.id === stop.id ? "highlighted" : ""} onClick={() => setHighlight(stop)}><span className="stop-index">{p(index + 1)}</span><span className="stop-marker" style={{ borderColor: selectedLine.color }} /><strong>{stop.name}</strong><small>کد {p(stop.id)}</small><MapPin size={15} /></button>)}</div><p className="detail-disclaimer"><Info size={14} /> خطوط روی نقشه به‌صورت شماتیک بین ایستگاه‌ها ترسیم شده‌اند.</p></> : <div className="empty-small">یک خط را انتخاب کنید.</div>}</section></div></div>}

        {section === "nearby" && <div className="inner-view"><SectionTitle eyebrow="دور و بر من" title="ایستگاه‌های نزدیک" description="نزدیک‌ترین ایستگاه‌ها را با موقعیت فعلی خودت پیدا کن." /><div className="nearby-grid"><section className="surface nearby-panel"><div className="nearby-intro"><div className="nearby-icon"><LocateFixed size={26} /></div><h3>ایستگاه بعدی همین نزدیکی‌هاست!</h3><p>با اجازه دسترسی به موقعیت مکانی، ایستگاه‌های اطرافت رو نشون می‌دیم.</p><button type="button" className="primary-button" disabled={locating} onClick={() => locate(false)}><Crosshair size={18} /> {locating ? "در حال مکان‌یابی..." : nearby.length ? "به‌روزرسانی موقعیت" : "پیدا کردن موقعیت من"}</button><small><ShieldCheck size={14} /> موقعیت مکانی شما ذخیره نمی‌شود.</small></div>{nearby.length > 0 && <div className="nearby-results"><div className="list-heading"><strong>ایستگاه‌های اطراف</strong><span>{p(nearby.length)} ایستگاه</span></div>{nearby.map(stop => <div className="nearby-row" key={stop.id}><span className="nearby-row-icon"><MapPin size={18} /></span><div><strong>{stop.name}</strong><small>کد {p(stop.id)} · {p(stop.lines.length)} خط</small><div className="nearby-actions"><button type="button" onClick={() => { setOrigin(stop); setOriginText(stop.name); setJourney(null); goPlanner(); }}>انتخاب به عنوان مبدأ</button><button type="button" onClick={() => { setDestination(stop); setDestinationText(stop.name); setJourney(null); goPlanner(); }}>مقصد</button></div></div><span className="distance">{stop.distance && stop.distance >= 1000 ? `${p((stop.distance / 1000).toFixed(1))} کیلومتر` : `${p(stop.distance || 0)} متر`}</span></div>)}</div>}</section><section className="surface nearby-map"><div className="card-heading"><div className="heading-icon mint"><MapPinned size={20} /></div><div><h2>نقشه اطراف شما</h2><p>{nearby.length ? "فاصله‌ها به‌صورت هوایی محاسبه می‌شوند" : "برای دیدن اطراف، موقعیت خود را فعال کن"}</p></div></div><TransitMap line={!nearby.length ? selectedLine : null} points={nearby.length ? nearby : undefined} onLocate={() => locate(false)} /><div className="map-help"><Info size={16} /> موقعیت‌ها و فاصله‌ها تقریبی‌اند و مسیر واقعی پیاده‌روی را نشان نمی‌دهند.</div></section></div></div>}

        {section === "favorites" && <div className="inner-view"><SectionTitle eyebrow="برای سفرهای تکراری" title="مسیرهای من" description="مسیرهای ذخیره‌شده‌ات همیشه همین‌جا هستند." /><section className="surface favorites-panel">{favorites.length ? <><div className="list-heading"><strong>مسیرهای ذخیره‌شده</strong><span>{p(favorites.length)} مسیر</span></div><div className="favorite-list">{favorites.map(item => <div className="favorite-item" key={item.id}><span className="favorite-icon"><Heart size={19} fill="currentColor" /></span><button type="button" className="favorite-main" onClick={() => void viewFavorite(item)}><strong>{item.originName} <ArrowLeft size={15} /> {item.destinationName}</strong><small>مشاهده و محاسبه دوباره مسیر</small></button><button type="button" className="icon-button delete-button" onClick={() => void deleteFavorite(item.id)} aria-label="حذف مسیر"><Trash2 size={18} /></button><button type="button" className="line-arrow" onClick={() => void viewFavorite(item)} aria-label="مشاهده مسیر"><ChevronLeft size={18} /></button></div>)}</div><p className="detail-disclaimer"><Info size={14} /> مسیرهای ذخیره‌شده به همین مرورگر تعلق دارند.</p></> : <div className="empty-state"><div className="empty-illustration"><Heart size={38} /><Sparkles size={18} /></div><h3>هنوز مسیری ذخیره نکردی!</h3><p>بعد از پیدا کردن مسیر، با زدن دکمه قلب می‌تونی اون رو برای سفرهای بعدی نگه داری.</p><button type="button" className="primary-button" onClick={goPlanner}>پیدا کردن مسیر <ArrowLeft size={17} /></button></div>}</section></div>}

        {section === "about" && <div className="inner-view"><SectionTitle eyebrow="با خیال راحت سفر کن" title="راهنما و منابع" description="چند نکته برای استفاده بهتر از تهران‌رو" /><div className="about-grid"><section className="surface about-card"><div className="heading-icon mint"><Info size={21} /></div><h3>درباره تهران‌رو</h3><p>تهران‌رو راهنمای جست‌وجو و مسیریابی میان ایستگاه‌های اتوبوس تندرو، شهری، مکمل، شبانه و ویژه تهران است. اطلاعات از مجموعه‌داده‌های عمومی و مشارکتی تهیه شده‌اند و ممکن است با وضعیت روز تفاوت داشته باشند.</p><div className="about-stats"><span><strong>{p(stationCount.toLocaleString("en-US"))}</strong><small>ایستگاه در داده‌ها</small></span><span><strong>{p(lines.length)}</strong><small>خط اتوبوس</small></span><span><strong>{p(counts.brt)}</strong><small>خط اصلی BRT</small></span></div></section><section className="surface about-card"><div className="heading-icon peach"><Clock3 size={21} /></div><h3>پیش از حرکت بدانید</h3><ul><li>زمان سفر یک برآورد ساده است، نه زمان رسیدن زنده یا برنامه حرکت رسمی.</li><li>مسیرها بین ایستگاه‌ها شماتیک‌اند و مسیر واقعی خیابان یا پیاده‌روی را نشان نمی‌دهند.</li><li>تعویض پیاده حداکثر ۱۸۰ متر و برای سکوهای هم‌نام تا ۴۵۰ متر، به‌صورت هوایی برآورد می‌شود.</li><li>فعال بودن خط، جهت حرکت، کرایه و ساعت خدمت‌رسانی را پیش از سفر بررسی کنید.</li><li>برای نقشه، جست‌وجو و مسیریابی به اتصال اینترنت نیاز است.</li></ul></section><section className="surface about-card source-card"><div className="heading-icon lavender"><Layers3 size={21} /></div><h3>منابع داده و مجوزها</h3><p>شبکه اتوبوس: داده باز <b>mosayeb-a/tehran-bus-data</b> تحت مجوز ODbL. نقشه: مشارکت‌کنندگان OpenStreetMap، سبک HOT و OpenStreetMap France. فونت: وزیرمتن با مجوز OFL.</p><div className="source-links"><a href="https://github.com/mosayeb-a/tehran-bus-data" target="_blank" rel="noreferrer">مخزن داده خطوط <ExternalLink size={15} /></a><a href="/data/TEHRAN-BUS-DATA-LICENSE.md" target="_blank">مجوز داده <ExternalLink size={15} /></a><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">حقوق نقشه <ExternalLink size={15} /></a><a href="/data/stations.json" target="_blank">داده اصلی ایستگاه‌ها <ExternalLink size={15} /></a></div></section><section className="surface about-card install-card"><div className="heading-icon mint"><Smartphone size={21} /></div><h3>همراهت روی گوشی</h3><p>تهران‌رو یک وب‌اپ قابل نصب است. از دکمه زیر یا منوی مرورگر اندروید، آن را به صفحه اصلی گوشی اضافه کن.</p><button type="button" className="primary-button" onClick={install}><Download size={17} /> نصب تهران‌رو</button></section></div></div>}
      </div>
      <footer className="site-footer"><span>با مهر، برای سفرهای شهری بهتر <Heart size={13} fill="currentColor" /></span><button type="button" onClick={() => { setSection("about"); window.scrollTo(0, 0); }}>منابع و راهنما</button></footer>
    </main>

    <nav className="mobile-nav" aria-label="ناوبری پایین صفحه"><button className={section === "home" ? "active" : ""} onClick={goHome}><House size={21} /><span>خانه</span></button><button onClick={goPlanner}><Route size={21} /><span>مسیریابی</span></button><button className={section === "lines" ? "active" : ""} onClick={() => browse("all")}><BusFront size={21} /><span>خطوط</span></button><button className={section === "nearby" ? "active" : ""} onClick={() => { setSection("nearby"); window.scrollTo(0, 0); }}><MapPin size={21} /><span>نزدیک من</span></button><button className={section === "favorites" ? "active" : ""} onClick={() => { setSection("favorites"); window.scrollTo(0, 0); }}><Bookmark size={21} /><span>مسیرهای من</span></button></nav>

    {searchOpen && <div className="modal-backdrop" onMouseDown={() => setSearchOpen(false)}><div className="search-modal" role="dialog" aria-modal="true" aria-label="جست‌وجوی سراسری" onMouseDown={event => event.stopPropagation()}><div className="modal-search"><Search size={21} /><input autoFocus value={globalQuery} onChange={event => setGlobalQuery(event.target.value)} placeholder="نام ایستگاه یا شماره خط را بنویس..." /><button type="button" onClick={() => setSearchOpen(false)} aria-label="بستن"><X size={19} /></button></div><div className="modal-results"><div className="dropdown-title">ایستگاه‌ها</div>{globalStations.length ? globalStations.map(stop => <button type="button" className="modal-result" key={stop.id} onClick={() => { setOrigin(stop); setOriginText(stop.name); setJourney(null); setSearchOpen(false); goPlanner(); flash("ایستگاه به عنوان مبدأ انتخاب شد."); }}><span className="station-option-icon"><MapPin size={16} /></span><span><strong>{stop.name}</strong><small>کد {p(stop.id)} · انتخاب به عنوان مبدأ</small></span><ChevronLeft size={16} /></button>) : <div className="dropdown-empty">ایستگاهی پیدا نشد.</div>}<div className="dropdown-title">خطوط</div>{globalLines.length ? globalLines.map(line => <button type="button" className="modal-result" key={line.id} onClick={() => { setSearchOpen(false); void openLine(line.id); }}><LineBadge id={line.id} color={line.color} compact /><span><strong>{shortLineName(line.id)}</strong><small>{line.from} ← {line.to}</small></span><ChevronLeft size={16} /></button>) : <div className="dropdown-empty">خطی پیدا نشد.</div>}</div></div></div>}
    {toast && <div className="toast" role="status"><Check size={16} /> {toast}<button type="button" onClick={() => setToast("")} aria-label="بستن پیام"><X size={15} /></button></div>}
  </div>;
}
