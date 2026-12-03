import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api from '../api/axios';
import {
    Trophy, Loader2, Plus, Search, Users, Eye, EyeOff,
    Trash2, Save, X, Settings, Bot, ClipboardCheck,
    ChevronDown, ChevronUp, RefreshCw, AlertTriangle, Clock,
    Play, Square, Award, List, BarChart2, Shield, Database, Copy, ClipboardPaste
} from 'lucide-react';
import KnockoutBracket from './KnockoutBracket';

/* ─────────────────── helpers ─────────────────── */
const normalizeStudent = (s) => ({
    id: s.student_id ?? s.studentId ?? s.id,
    name: s.student_name ?? s.studentName ?? s.name ?? '—',
    email: s.student_email ?? s.email ?? '',
});

const normalizeOption = (o) => ({
    text: String(o?.text ?? o?.Text ?? o?.option_text ?? ''),
    is_correct: !!(o?.is_correct ?? o?.isCorrect ?? o?.IsCorrect),
});

const normalizeQuestionsForEdit = (questions) =>
    (questions || []).map(q => ({
        text: String(q?.text ?? q?.Text ?? ''),
        type: q?.type ?? q?.Type ?? 'mcq',
        degree: Number(q?.degree ?? q?.Degree ?? 1) || 1,
        options: (q?.options ?? q?.Options ?? []).length
            ? (q.options ?? q.Options).map(normalizeOption)
            : [{ text: '', is_correct: true }, { text: '', is_correct: false }],
    }));

const roundStatusLabel = (s) => ({ draft: 'مسودة', active: 'نشطة', closed: 'منتهية' }[s] || s);
const phaseLabel = (phase) => ({ groups: 'دور المجموعات', knockout: 'خروج المغلوب', finished: 'انتهت', league: 'الدوري' }[phase] || phase);
const formatTime = (sec) => {
    if (sec == null) return '—';
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
};

/* ─────────────────── component ─────────────────── */
const CourseCompetitionPanel = ({ courseId, students: studentsProp }) => {
    /* ── top-level tab ── */
    const [mainTab, setMainTab] = useState('active'); // 'active' | 'archive'

    /* ── active competitions (summaries) ── */
    const [summaries, setSummaries] = useState({ cup: null, league: null });
    const [compIndex, setCompIndex] = useState({ cup: 0, league: 0 }); // which comp is selected when multiple
    const [loadingSummary, setLoadingSummary] = useState(true);

    /* ── finished list (archive tab) ── */
    const [archived, setArchived] = useState([]);
    const [loadingArchive, setLoadingArchive] = useState(false);
    const [archiveLoaded, setArchiveLoaded] = useState(false);

    /* ── selected competition type ── */
    const [activeType, setActiveType] = useState('league');

    /* ── details per comp (lazy) ── */
    // { [compId]: { overview, rounds, standings, matches, bracket, loadingRounds, loadingStandings, loadingMatches, loadingBracket } }
    const [details, setDetails] = useState({});
    const [detailsTab, setDetailsTab] = useState({}); // { [compId]: 'rounds'|'standings'|'matches'|'bracket'|'settings' }

    /* ── students ── */
    const [students, setStudents] = useState([]);
    const [enrolledIds, setEnrolledIds] = useState({}); // { league: Set<id>, cup: Set<id> }
    const [availableExams, setAvailableExams] = useState({ course_exams: [], standalone_exams: [] });

    /* ── create form ── */
    const [creating, setCreating] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [studentSearch, setStudentSearch] = useState('');
    const [form, setForm] = useState({ type: 'league', student_ids: [], questions_per_round: 5, time_limit_minutes: 15 });

    /* ── round questions editor ── */
    const [saving, setSaving] = useState(false);
    const [editQuestions, setEditQuestions] = useState(null);
    const [editRoundId, setEditRoundId] = useState(null);
    const [editCompId, setEditCompId] = useState(null);
    const [copyExamForm, setCopyExamForm] = useState({ lesson: [], standalone: [] });

    /* ── modals ── */
    const [tieModal, setTieModal] = useState(null);
    const [matchDetail, setMatchDetail] = useState(null);
    const [answersView, setAnswersView] = useState(null);
    const [settingsModal, setSettingsModal] = useState(null); // { comp }
    const [settingsForm, setSettingsForm] = useState({});
    const [savingSettings, setSavingSettings] = useState(false);

    /* ── bank modal ── */
    const [bankModal, setBankModal] = useState(null); // { comp }
    const [bankQuestions, setBankQuestions] = useState([]);
    const [loadingBank, setLoadingBank] = useState(false);
    const [savingBank, setSavingBank] = useState(false);
    const [bankCopyExamForm, setBankCopyExamForm] = useState({ lesson: [], standalone: [] });

    /* ── AI helper (shared: round editor + bank) ── */
    const [aiTopic, setAiTopic] = useState('');
    const [aiCount, setAiCount] = useState(10);
    const [aiPasteText, setAiPasteText] = useState('');
    const [aiCopied, setAiCopied] = useState(false);
    const [aiParseError, setAiParseError] = useState('');

    /* ── collapsible sections in modals ── */
    const [bankCopyOpen, setBankCopyOpen] = useState(false);
    const [roundCopyOpen, setRoundCopyOpen] = useState(false);

    /* ═══════════════════════════════════════════
       DATA LOADING
    ═══════════════════════════════════════════ */
    const loadSummaries = useCallback(async () => {
        setLoadingSummary(true);
        try {
            const res = await api.get(`/teacher/courses/${courseId}/competitions`);
            setSummaries(res.data?.data || { cup: null, league: null });
        } catch (e) {
            console.error('Failed to load competitions summary', e);
            setSummaries({ cup: null, league: null });
        } finally {
            setLoadingSummary(false);
        }
    }, [courseId]);

    const loadStudents = useCallback(async () => {
        try {
            const res = await api.get(`/teacher/courses/${courseId}/students`);
            const raw = res.data?.data ?? res.data ?? [];
            setStudents(Array.isArray(raw) ? raw : []);
        } catch (e) { setStudents([]); }
    }, [courseId]);

    const loadExams = useCallback(async () => {
        try {
            const [examRes, lessonsRes, unitsRes] = await Promise.allSettled([
                api.get(`/teacher/courses/${courseId}/competitions/available-exams`),
                api.get(`/teacher/courses/${courseId}/lessons`),
                api.get(`/teacher/courses/${courseId}/units`),
            ]);
            let exams = examRes.status === 'fulfilled'
                ? (examRes.value.data?.data || { course_exams: [], standalone_exams: [] })
                : { course_exams: [], standalone_exams: [] };

            const lessonsData = lessonsRes.status === 'fulfilled' ? (lessonsRes.value.data?.data || []) : [];
            const unitsData = unitsRes.status === 'fulfilled' ? (unitsRes.value.data?.data || []) : [];
            const unitsById = Object.fromEntries((unitsData || []).map(u => [u.id, { title: u.title, sort_order: u.sort_order ?? 9999 }]));
            const lessonById = Object.fromEntries((lessonsData || []).map(l => [l.id, l]));

            if (!exams.course_exams?.length && lessonsData.length) {
                const fromLessons = lessonsData
                    .filter(l => (l.type || '').toLowerCase() === 'exam')
                    .map(l => {
                        const unitId = l.unit_id ?? 0;
                        const unit = unitsById[unitId];
                        return {
                            id: l.id,
                            title: l.exam?.title || l.title,
                            source: 'lesson',
                            questions_count: l.exam?.questions?.length ?? 0,
                            unit_id: unitId,
                            unit_title: unit?.title || (unitId > 0 ? `وحدة #${unitId}` : 'بدون وحدة'),
                            unit_sort_order: unit?.sort_order ?? 9999,
                        };
                    });
                if (fromLessons.length) exams = { ...exams, course_exams: fromLessons };
            } else if (exams.course_exams?.length) {
                exams = {
                    ...exams,
                    course_exams: exams.course_exams.map(ex => {
                        if (ex.unit_id != null && ex.unit_title) return ex;
                        const lesson = lessonById[ex.id];
                        const unitId = ex.unit_id ?? lesson?.unit_id ?? 0;
                        const unit = unitsById[unitId];
                        return {
                            ...ex,
                            unit_id: unitId,
                            unit_title: ex.unit_title || unit?.title || (unitId > 0 ? `وحدة #${unitId}` : 'بدون وحدة'),
                            unit_sort_order: ex.unit_sort_order ?? unit?.sort_order ?? 9999,
                        };
                    }),
                };
            }
            setAvailableExams(exams);
        } catch (e) { console.error(e); }
    }, [courseId]);

    // Load comp details lazily (rounds, standings, matches, bracket, overview)
    const loadCompDetails = useCallback(async (compId, section) => {
        if (!compId) return;
        setDetails(prev => ({ ...prev, [compId]: { ...(prev[compId] || {}), [`loading_${section}`]: true } }));
        try {
            let data;
            if (section === 'rounds') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/rounds`);
                data = res.data?.data || [];
            } else if (section === 'standings') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/standings`);
                data = res.data?.data || [];
            } else if (section === 'matches') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/matches`);
                data = res.data?.data || [];
            } else if (section === 'bracket') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/bracket`);
                data = res.data?.data || null;
            } else if (section === 'overview') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/overview`);
                data = res.data?.data || null;
            } else if (section === 'bank') {
                const res = await api.get(`/teacher/courses/${courseId}/competitions/${compId}/bank`);
                data = res.data?.data || [];
            }
            setDetails(prev => ({
                ...prev,
                [compId]: { ...(prev[compId] || {}), [section]: data, [`loading_${section}`]: false }
            }));
        } catch (e) {
            console.error(`Failed to load ${section} for competition ${compId}`, e);
            setDetails(prev => ({ ...prev, [compId]: { ...(prev[compId] || {}), [`loading_${section}`]: false } }));
        }
    }, [courseId]);

    const loadArchive = useCallback(async () => {
        setLoadingArchive(true);
        try {
            // جيب كل المسابقات (نشطة ومنتهية) واعرض المنتهية بس في تاب السجل
            const res = await api.get(`/teacher/courses/${courseId}/competitions/list`);
            const all = res.data?.data || [];
            setArchived(all.filter(c => c.phase === 'finished' || c.is_archived));
            setArchiveLoaded(true);
        } catch (e) { console.error(e); }
        finally { setLoadingArchive(false); }
    }, [courseId]);

    // Initial load
    useEffect(() => {
        loadSummaries();
        loadStudents();
        loadExams();
    }, [courseId]);

    // Load details when active type comp becomes known
    useEffect(() => {
        const comp = summaries[activeType];
        if (comp?.id) {
            const tab = detailsTab[comp.id] || 'rounds';
            if (!details[comp.id]?.[tab] && !details[comp.id]?.[`loading_${tab}`]) {
                loadCompDetails(comp.id, tab);
            }
        }
    }, [summaries, activeType, detailsTab]);

    // Load archive when tab switches
    useEffect(() => {
        if (mainTab === 'archive' && !archiveLoaded) loadArchive();
    }, [mainTab]);

    // Sync studentsProp
    useEffect(() => {
        if (studentsProp?.length) setStudents(studentsProp);
    }, [studentsProp]);

    /* helper: refresh a comp's details after action */
    const refreshComp = async (compId, sections = ['rounds', 'standings', 'matches']) => {
        await loadSummaries();
        for (const s of sections) {
            await loadCompDetails(compId, s);
        }
    };

    /* ═══════════════════════════════════════════
       COMPUTED
    ═══════════════════════════════════════════ */
    const filteredStudents = useMemo(() => {
        const q = studentSearch.trim().toLowerCase();
        // Exclude students already enrolled in an active comp of the same type
        const enrolled = enrolledIds[form.type] ?? new Set();
        const list = students.map(normalizeStudent).filter(s => !enrolled.has(s.id));
        return q ? list.filter(s => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)) : list;
    }, [students, studentSearch, enrolledIds, form.type]);

    const filteredSelectedCount = useMemo(() => {
        const ids = new Set(filteredStudents.map(s => s.id));
        return form.student_ids.filter(id => ids.has(id)).length;
    }, [filteredStudents, form.student_ids]);

    const allFilteredSelected = filteredStudents.length > 0 && filteredSelectedCount === filteredStudents.length;

    const courseExamsByUnit = useMemo(() => {
        const map = new Map();
        for (const ex of (availableExams.course_exams || [])) {
            const unitId = ex.unit_id ?? 0;
            if (!map.has(unitId)) map.set(unitId, { unit_id: unitId, unit_title: ex.unit_title || (unitId > 0 ? `وحدة #${unitId}` : 'بدون وحدة'), unit_sort_order: ex.unit_sort_order ?? 9999, exams: [] });
            map.get(unitId).exams.push(ex);
        }
        return [...map.values()].sort((a, b) => (a.unit_sort_order - b.unit_sort_order) || String(a.unit_title).localeCompare(String(b.unit_title), 'ar'));
    }, [availableExams.course_exams]);

    /* ═══════════════════════════════════════════
       ACTIONS
    ═══════════════════════════════════════════ */
    const toggleStudent = (id) => setForm(f => ({ ...f, student_ids: f.student_ids.includes(id) ? f.student_ids.filter(x => x !== id) : [...f.student_ids, id] }));
    const toggleAllFiltered = (select) => {
        const ids = filteredStudents.map(s => s.id);
        setForm(f => {
            if (select) return { ...f, student_ids: [...new Set([...f.student_ids, ...ids])] };
            const idSet = new Set(ids);
            return { ...f, student_ids: f.student_ids.filter(x => !idSet.has(x)) };
        });
    };

    const loadEnrolledIds = async (compType) => {
        const comp = summaries[compType];
        if (!comp) return;
        // Check if already loaded in details standings
        const standingsFromDetails = details[comp.id]?.standings;
        if (standingsFromDetails?.length) {
            setEnrolledIds(prev => ({
                ...prev,
                [compType]: new Set(standingsFromDetails.map(p => p.student_id ?? p.id ?? p.userId))
            }));
            return;
        }
        // Otherwise fetch from API
        try {
            const res = await api.get(`/teacher/courses/${courseId}/competitions/${comp.id}/standings`);
            const data = res.data?.data ?? res.data ?? [];
            const list = Array.isArray(data) ? data : (data.standings ?? data.participants ?? []);
            setEnrolledIds(prev => ({
                ...prev,
                [compType]: new Set(list.map(p => p.student_id ?? p.id ?? p.userId))
            }));
        } catch { /* silent — just show all students */ }
    };

    const handleCreate = async () => {
        const studentIds = form.student_ids.map(Number).filter(id => Number.isFinite(id) && id > 0);
        if (studentIds.length < 2) { alert('اختر طالبين على الأقل'); return; }
        setCreating(true);
        try {
            await api.post(`/teacher/courses/${courseId}/competitions`, {
                type: form.type, student_ids: studentIds,
                questions_per_round: Number(form.questions_per_round) || 5,
                time_limit_seconds: (Number(form.time_limit_minutes) || 15) * 60,
            });
            setShowForm(false);
            setForm({ type: 'league', student_ids: [], questions_per_round: 5, time_limit_minutes: 15 });
            setActiveType(form.type);
            await loadSummaries();
            alert('تم إنشاء المسابقة. أضف أسئلة الجولة 1 ثم فعّلها.');
        } catch (e) {
            alert(e.response?.data?.message || e.response?.data?.detail || e.message || 'فشل إنشاء المسابقة');
        } finally { setCreating(false); }
    };

    const toggleShowAnswers = async (comp) => {
        try {
            await api.put(`/teacher/courses/${courseId}/competitions/${comp.id}/show-answers`, { allow_show_answers: !comp.allow_show_answers });
            await loadSummaries();
        } catch (e) { alert('فشل تحديث الإعداد'); }
    };

    const activateRound = async (comp, roundId) => {
        if (!window.confirm('تفعيل هذه الجولة؟ الطلاب يقدروا يلعبوا فوراً.')) return;
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${roundId}/activate`);
            await refreshComp(comp.id, ['rounds', 'standings']);
            alert('تم تفعيل الجولة');
        } catch (e) {
            const data = e.response?.data;
            if (data?.code === 'tie_break_required' && data?.ties?.length) { setTieModal({ compId: comp.id, compType: comp.type, ties: data.ties }); return; }
            alert(data?.message || 'أضف أسئلة أولاً');
        }
    };

    const startNextRound = async (comp) => {
        const overview = details[comp.id]?.overview;
        const roundLimits = overview?.round_limits;
        const finishCup = canFinishCup(comp, roundLimits);
        const atUnplayedFinal = isCupFinalBracket(comp, roundLimits) && !finishCup;
        const confirmMsg = finishCup
            ? 'إنهاء البطولة؟ سيتم اعتماد نتيجة النهائي وإعلان البطل.'
            : atUnplayedFinal
                ? 'إنشاء جولة النهائي؟ الاتنين المتأهلين هيلعبوا جولة أسئلة تحدد المركز الأول والثاني.'
                : 'إغلاق الجولة الحالية؟ من لم يسلّم = 0. ثم إنشاء جولة جديدة.';
        if (!window.confirm(confirmMsg)) return;
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/next`);
            await refreshComp(comp.id, ['rounds', 'standings', 'matches', 'overview']);
            alert(finishCup ? 'تم إنهاء البطولة.' : atUnplayedFinal ? 'تم إنشاء جولة النهائي (مسودة).' : 'تم إغلاق الجولة وإنشاء جولة جديدة.');
        } catch (e) {
            const data = e.response?.data;
            if (data?.code === 'tie_break_required' && data?.ties?.length) { setTieModal({ compId: comp.id, compType: comp.type, ties: data.ties }); return; }
            alert(data?.message || 'فشل');
        }
    };

    const closeActiveRound = async (comp) => {
        if (!window.confirm('إنهاء الجولة الحالية وحساب نتائجها؟')) return;
        try {
            const res = await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/close-active`);
            await refreshComp(comp.id, ['rounds', 'standings', 'matches', 'overview']);
            alert(res.data?.message || 'تم إنهاء الجولة');
        } catch (e) {
            const data = e.response?.data;
            if (data?.code === 'tie_break_required' && data?.ties?.length) { setTieModal({ compId: comp.id, compType: comp.type, ties: data.ties }); return; }
            alert(data?.message || 'فشل إنهاء الجولة');
        }
    };

    const addRound = async (comp) => {
        const overview = details[comp.id]?.overview;
        if (overview?.round_limits?.can_add_round === false) {
            alert(`لا يمكن إضافة جولة — الحد الأقصى ${overview.round_limits.max_rounds} جولة`);
            return;
        }
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds`, {
                questions_per_round: comp.questions_per_round || 5,
                time_limit_seconds: comp.time_limit_seconds || 900,
            });
            await refreshComp(comp.id, ['rounds', 'overview']);
            setDetailsTab(prev => ({ ...prev, [comp.id]: 'rounds' }));
        } catch (e) { alert(e.response?.data?.message || 'فشل إضافة جولة'); }
    };

    const updateRoundSettings = async (comp, roundId, field, value) => {
        const roundsList = details[comp.id]?.rounds || [];
        const round = roundsList.find(r => r.id === roundId);
        if (!round) return;
        try {
            await api.put(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${roundId}/settings`, {
                questions_per_round: field === 'q' ? Number(value) : round.questions_per_round,
                time_limit_seconds: field === 't' ? Number(value) * 60 : round.time_limit_seconds,
            });
            await loadCompDetails(comp.id, 'rounds');
        } catch (e) { alert('فشل تحديث الإعدادات'); }
    };

    const startKnockout = async (comp) => {
        if (!window.confirm('بدء مرحلة خروج المغلوب؟')) return;
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/start-knockout`);
            await refreshComp(comp.id, ['rounds', 'standings', 'matches', 'bracket', 'overview']);
            alert('تم بدء مرحلة خروج المغلوب');
        } catch (e) { alert(e.response?.data?.message || 'تأكد من اكتمال مباريات المجموعات أولاً'); }
    };

    const finalizeLeague = async (comp) => {
        if (!window.confirm('احتساب نتائج مباريات الدوري؟')) return;
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/finalize-matches`);
            await refreshComp(comp.id, ['standings', 'matches']);
            alert('تم احتساب نتائج الدوري');
        } catch (e) { alert(e.response?.data?.message || 'فشل'); }
    };

    const deleteComp = async (comp) => {
        const typeName = comp.type === 'cup' ? 'الكأس' : 'الدوري';
        if (!window.confirm(`حذف مسابقة ${typeName} نهائياً؟\nالبيانات كلها هتتمسح ولا يمكن التراجع.`)) return;
        if (!window.confirm('تأكيد الحذف النهائي؟')) return;
        try {
            await api.delete(`/teacher/courses/${courseId}/competitions/${comp.id}`);
            setArchiveLoaded(false);
            await loadSummaries();
            alert(`تم حذف مسابقة ${typeName} نهائياً`);
        } catch (e) { alert(e.response?.data?.message || 'فشل الحذف'); }
    };

    const pickKnockoutWinner = async (compId, matchId, winnerId) => {
        try {
            const res = await api.post(`/teacher/courses/${courseId}/competitions/${compId}/matches/${matchId}/pick-winner`, { winner_id: winnerId });
            await refreshComp(compId, ['standings', 'matches', 'bracket', 'overview']);
            const remaining = res.data?.data?.pending_ties || [];
            if (!remaining.length) { setTieModal(null); alert('تم اختيار الفائز.'); }
            else setTieModal(m => m ? { ...m, ties: remaining } : null);
        } catch (e) { alert(e.response?.data?.message || 'فشل'); }
    };

    const openRoundEditor = async (comp, round) => {
        setEditRoundId(round.id);
        setEditCompId(comp.id);
        setActiveType(comp.type);
        setCopyExamForm({ lesson: [], standalone: [] });
        // Load questions from server
        try {
            const res = await api.get(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${round.id}/questions`);
            setEditQuestions(normalizeQuestionsForEdit(res.data?.data || []));
        } catch (e) {
            setEditQuestions([]);
        }
    };

    const saveQuestions = async () => {
        const comp = summaries[activeType];
        if (!comp || !editRoundId) return;
        setSaving(true);
        try {
            await api.put(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${editRoundId}/questions`, {
                questions: editQuestions.map((q, i) => ({
                    id: 0, text: q.text, type: q.type || 'mcq', degree: q.degree || 1, sort_order: i,
                    options: (q.options || []).map(o => ({ id: 0, text: String(o.text ?? ''), is_correct: !!(o.is_correct ?? o.isCorrect) })),
                })),
            });
            setEditQuestions(null);
            setEditRoundId(null);
            setEditCompId(null);
            await loadCompDetails(comp.id, 'rounds');
            alert('تم حفظ أسئلة الجولة');
        } catch (e) { alert('فشل حفظ الأسئلة'); }
        finally { setSaving(false); }
    };

    const copyExamToRound = async (comp) => {
        if (!editRoundId) return;
        if (!copyExamForm.lesson.length && !copyExamForm.standalone.length) { alert('اختر امتحان للنسخ'); return; }
        try {
            await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${editRoundId}/copy-from-exam`, {
                lesson_exam_ids: copyExamForm.lesson, standalone_exam_ids: copyExamForm.standalone,
            });
            const res = await api.get(`/teacher/courses/${courseId}/competitions/${comp.id}/rounds/${editRoundId}/questions`);
            setEditQuestions(normalizeQuestionsForEdit(res.data?.data || []));
            await loadCompDetails(comp.id, 'rounds');
            alert('تم نسخ الأسئلة لهذه الجولة فقط');
        } catch (e) { alert(e.response?.data?.message || 'فشل النسخ'); }
    };

    const openMatchDetail = async (comp, match) => {
        try {
            const res = await api.get(`/teacher/courses/${courseId}/competitions/${comp.id}/matches/${match.id}`);
            setMatchDetail({ comp, data: res.data?.data });
            setAnswersView(null);
        } catch (e) { alert('فشل تحميل تفاصيل المباراة'); }
    };

    const showPlayerAnswers = (playerKey, playerName) => {
        if (!matchDetail?.data?.rounds) return;
        const rounds = matchDetail.data.rounds
            .map(r => ({ round_number: r.round_number, submission: r[`${playerKey}_submission`] }))
            .filter(r => r.submission?.submitted);
        setAnswersView({ playerName, rounds });
    };

    const openSettings = async (comp) => {
        setSettingsModal({ comp });
        setSettingsForm({
            title: comp.title || '',
            questions_per_round: comp.questions_per_round || 5,
            time_limit_minutes: Math.round((comp.time_limit_seconds || 900) / 60),
            allow_show_answers: comp.allow_show_answers ?? false,
            schedule_enabled: comp.schedule_enabled ?? false,
            round_duration_hours: comp.round_duration_hours || 24,
        });
        // load overview for round_limits
        if (!details[comp.id]?.overview) loadCompDetails(comp.id, 'overview');
    };

    const saveSettings = async () => {
        if (!settingsModal?.comp) return;
        const comp = settingsModal.comp;
        setSavingSettings(true);
        try {
            await api.put(`/teacher/courses/${courseId}/competitions/${comp.id}/settings`, {
                title: settingsForm.title || undefined,
                questions_per_round: Number(settingsForm.questions_per_round) || undefined,
                time_limit_seconds: (Number(settingsForm.time_limit_minutes) || 15) * 60,
                allow_show_answers: settingsForm.allow_show_answers,
                schedule_enabled: settingsForm.schedule_enabled,
                round_duration_hours: Number(settingsForm.round_duration_hours) || undefined,
            });
            setSettingsModal(null);
            await loadSummaries();
            await loadCompDetails(comp.id, 'rounds');
            alert('تم حفظ الإعدادات');
        } catch (e) { alert(e.response?.data?.message || 'فشل حفظ الإعدادات'); }
        finally { setSavingSettings(false); }
    };

    const resumeSchedule = async (comp) => {
        try {
            const res = await api.post(`/teacher/courses/${courseId}/competitions/${comp.id}/schedule/resume`);
            await loadSummaries();
            if (res.data?.status !== 'success') alert(res.data?.message || 'لا يزال متوقفاً');
        } catch (e) { alert(e.response?.data?.message || 'فشل'); }
    };

    /* ── bank actions ── */
    const openBank = async (comp) => {
        setBankModal({ comp });
        setBankCopyExamForm({ lesson: [], standalone: [] });
        setLoadingBank(true);
        try {
            const res = await api.get(`/teacher/courses/${courseId}/competitions/${comp.id}/bank`);
            setBankQuestions(normalizeQuestionsForEdit(res.data?.data || []));
        } catch (e) { setBankQuestions([]); }
        finally { setLoadingBank(false); }
    };

    const saveBank = async () => {
        if (!bankModal?.comp) return;
        setSavingBank(true);
        try {
            await api.put(`/teacher/courses/${courseId}/competitions/${bankModal.comp.id}/bank`, {
                questions: bankQuestions.map((q, i) => ({
                    id: 0, text: q.text, type: q.type || 'mcq', degree: q.degree || 1, sort_order: i,
                    options: (q.options || []).map(o => ({ id: 0, text: String(o.text ?? ''), is_correct: !!(o.is_correct ?? o.isCorrect) })),
                })),
            });
            setBankModal(null);
            alert('تم حفظ بنك الأسئلة');
        } catch (e) { alert(e.response?.data?.message || 'فشل حفظ البنك'); }
        finally { setSavingBank(false); }
    };

    const appendExamsToBank = async () => {
        if (!bankModal?.comp) return;
        if (!bankCopyExamForm.lesson.length && !bankCopyExamForm.standalone.length) { alert('اختر امتحان للنسخ'); return; }
        try {
            const res = await api.post(`/teacher/courses/${courseId}/competitions/${bankModal.comp.id}/bank/copy-from-exam`, {
                lesson_exam_ids: bankCopyExamForm.lesson,
                standalone_exam_ids: bankCopyExamForm.standalone,
            });
            setBankQuestions(normalizeQuestionsForEdit(res.data?.data || []));
            setBankCopyExamForm({ lesson: [], standalone: [] });
            alert('تم نسخ الأسئلة للبنك');
        } catch (e) { alert(e.response?.data?.message || 'فشل النسخ'); }
    };

    const addBankQuestion = () => setBankQuestions(qs => [...(qs || []), { text: '', type: 'mcq', degree: 1, options: [{ text: '', is_correct: true }, { text: '', is_correct: false }] }]);
    const deleteBankQuestion = (idx) => setBankQuestions(qs => qs.filter((_, i) => i !== idx));
    const updateBankQuestionField = (qi, field, value) => setBankQuestions(qs => { const c = [...qs]; c[qi] = { ...c[qi], [field]: value }; return c; });
    const updateBankOption = (qi, oi, field, value) => setBankQuestions(qs => {
        const c = [...qs], options = [...(c[qi].options || [])];
        if (field === 'is_correct' && value) options.forEach((o, j) => { options[j] = { ...o, is_correct: j === oi }; });
        else options[oi] = { ...options[oi], [field]: value };
        c[qi] = { ...c[qi], options };
        return c;
    });
    const addBankOption = (qi) => setBankQuestions(qs => { const c = [...qs]; c[qi] = { ...c[qi], options: [...(c[qi].options || []), { text: '', is_correct: false }] }; return c; });
    const deleteBankOption = (qi, oi) => setBankQuestions(qs => {
        const c = [...qs], options = (c[qi].options || []).filter((_, j) => j !== oi);
        if (options.length && !options.some(o => o.is_correct)) options[0] = { ...options[0], is_correct: true };
        c[qi] = { ...c[qi], options: options.length >= 2 ? options : c[qi].options };
        return c;
    });

    /* ── AI question generation ── */
    const buildAiPrompt = () => {
        return `أنشئ أسئلة اختيار من متعدد وأعد الإجابة بصيغة JSON فقط بدون أي نص خارج الـ JSON.

الشكل المطلوب:
{"questions":[{"text":"نص السؤال","options":[{"text":"الاختيار أ","is_correct":true},{"text":"الاختيار ب","is_correct":false}]}]}

القواعد:
- is_correct: true لاختيار واحد فقط في كل سؤال
- الاختيارات 2 على الأقل
- لا تكتب أي شيء خارج الـ JSON
- استخدم علامات الاقتباس العادية " وليس المائلة`;
    };

    const copyAiPrompt = async (target) => {
        // target: 'round' | 'bank'
        const prompt = buildAiPrompt();
        try {
            await navigator.clipboard.writeText(prompt);
            setAiCopied(true);
            setTimeout(() => setAiCopied(false), 2500);
        } catch (e) {
            // fallback
            const ta = document.createElement('textarea');
            ta.value = prompt;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            setAiCopied(true);
            setTimeout(() => setAiCopied(false), 2500);
        }
    };

    const parseAiJson = (target) => {
        // target: 'round' | 'bank'
        setAiParseError('');
        const raw = aiPasteText.trim();
        if (!raw) { setAiParseError('الصق نص الـ JSON أولاً'); return; }
        try {
            // Support three formats:
            // 1. { "questions": [...] }  — standard wrapper
            // 2. [...]                   — bare array
            // 3. Markdown code block wrapping either of the above
            let qs;
            // Try bare array first
            const arrMatch = raw.match(/\[[\s\S]*\]/);
            const objMatch = raw.match(/\{[\s\S]*\}/);
            if (objMatch) {
                const parsed = JSON.parse(objMatch[0]);
                qs = parsed?.questions ?? (Array.isArray(parsed) ? parsed : null);
            } else if (arrMatch) {
                qs = JSON.parse(arrMatch[0]);
            }
            if (!Array.isArray(qs) || !qs.length) throw new Error('لا توجد أسئلة في الـ JSON');
            const normalized = normalizeQuestionsForEdit(qs);
            if (target === 'bank') {
                setBankQuestions(prev => [...(prev || []), ...normalized]);
            } else {
                setEditQuestions(prev => [...(prev || []), ...normalized]);
            }
            setAiPasteText('');
            setAiParseError('');
        } catch (e) {
            setAiParseError(`خطأ في تحويل الـ JSON: ${e.message}`);
        }
    };

    const renderAiPanel = (target) => (
        <div className="rounded-2xl border border-purple-200 bg-purple-50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-purple-700 font-bold text-sm">
                <Bot size={16} /> توليد أسئلة بالذكاء الاصطناعي
            </div>
            <div className="flex flex-wrap gap-3">
                <div className="flex items-end">
                    <button
                        onClick={() => copyAiPrompt(target)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${aiCopied ? 'bg-emerald-500 text-white' : 'bg-purple-600 text-white hover:bg-purple-700'}`}
                    >
                        {aiCopied ? <><ClipboardCheck size={15} /> تم النسخ!</> : <><Copy size={15} /> نسخ Prompt للـ AI</>}
                    </button>
                </div>
            </div>
            <div className="space-y-2">
                <label className="block text-xs text-purple-600">الصق رد الـ AI هنا (JSON)</label>
                <textarea
                    rows={5}
                    placeholder={'{\n  "questions": [...]\n}'}
                    value={aiPasteText}
                    onChange={e => setAiPasteText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-400 resize-y"
                    dir="ltr"
                />
                {aiParseError && <p className="text-rose-600 text-xs">{aiParseError}</p>}
                <button
                    onClick={() => parseAiJson(target)}
                    disabled={!aiPasteText.trim()}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-40"
                >
                    <ClipboardPaste size={15} /> تحويل للأسئلة وإضافتها
                </button>
            </div>
        </div>
    );

    /* ═══════════════════════════════════════════
       HELPER FLAGS
    ═══════════════════════════════════════════ */
    const canFinishCup = (comp, roundLimits) =>
        comp?.type === 'cup' && (roundLimits?.ready_to_finish_cup === true || comp?.phase === 'finished');

    const isCupFinalBracket = (comp, roundLimits) =>
        comp?.type === 'cup' && roundLimits?.is_final_round === true;

    /* ═══════════════════════════════════════════
       SUB SECTION: Details Tab
    ═══════════════════════════════════════════ */
    const getCompTab = (compId) => detailsTab[compId] || 'rounds';
    const setCompTab = (compId, tab) => {
        setDetailsTab(prev => ({ ...prev, [compId]: tab }));
        // Lazy-load if not yet loaded
        if (!details[compId]?.[tab] && !details[compId]?.[`loading_${tab}`]) {
            loadCompDetails(compId, tab);
        }
        // Also load overview if not loaded
        if (!details[compId]?.overview && !details[compId]?.loading_overview) {
            loadCompDetails(compId, 'overview');
        }
    };

    const sortMatches = (matches) => [...(matches || [])].sort((a, b) => {
        const key = m => ({ tie_pending: 0, partial: 1, pending: 2 }[m.status] ?? 3);
        return key(a) - key(b);
    });

    /* ═══════════════════════════════════════════
       RENDER HELPERS
    ═══════════════════════════════════════════ */
    const renderLoading = () => (
        <div className="flex justify-center py-8"><Loader2 className="animate-spin text-indigo-400" size={28} /></div>
    );

    const renderRoundsTab = (comp) => {
        const compDetails = details[comp.id] || {};
        const rounds = compDetails.rounds || [];
        const overview = compDetails.overview || {};
        const roundLimits = overview?.round_limits;
        const finishCup = canFinishCup(comp, roundLimits);
        const atUnplayedFinal = isCupFinalBracket(comp, roundLimits) && !finishCup;

        return (
            <div className="space-y-3">
                {/* action buttons row */}
                <div className="flex flex-wrap gap-2">
                    {roundLimits?.can_add_round !== false && (
                        <button onClick={() => addRound(comp)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                            <Plus size={15} /> جولة جديدة
                        </button>
                    )}
                    <button
                        onClick={() => startNextRound(comp)}
                        disabled={!finishCup && roundLimits?.can_add_round === false && !rounds.some(r => r.status === 'draft')}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed ${finishCup ? 'bg-emerald-600' : 'bg-amber-500'}`}
                    >
                        <Play size={15} /> {finishCup ? 'إنهاء البطولة' : (atUnplayedFinal ? 'جولة النهائي' : 'الجولة التالية')}
                    </button>
                    {comp.active_round && comp.phase !== 'finished' && (
                        <button onClick={() => closeActiveRound(comp)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold">
                            <Square size={15} /> إنهاء الجولة الحالية
                        </button>
                    )}
                    {comp.type === 'cup' && comp.phase === 'groups' && (
                        <button onClick={() => startKnockout(comp)} className="px-4 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-sm font-bold">
                            بدء خروج المغلوب
                        </button>
                    )}
                    {comp.type === 'league' && comp.phase === 'league' && (
                        <button onClick={() => finalizeLeague(comp)} className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-bold">
                            احتساب نتائج الدوري
                        </button>
                    )}
                </div>

                {/* schedule pause alert */}
                {comp.schedule_paused && (
                    <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                        <p className="text-sm text-amber-800 flex-1">{comp.schedule_pause_message || 'الجدولة متوقفة'}</p>
                        <button onClick={() => resumeSchedule(comp)} className="text-xs font-bold text-amber-700 border border-amber-300 px-3 py-1.5 rounded-lg">
                            استئناف
                        </button>
                    </div>
                )}

                {/* pending ties */}
                {(overview?.pending_ties_count ?? 0) > 0 && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                        <p className="font-bold text-rose-800 text-sm flex items-center gap-2"><AlertTriangle size={15} /> تعادل في خروج المغلوب — اختر الفائز قبل الجولة التالية</p>
                    </div>
                )}

                {/* rounds list */}
                {compDetails.loading_rounds ? renderLoading() : (
                    <div className="space-y-2">
                        {rounds.map(round => (
                            <div key={round.id} className={`flex flex-wrap items-center gap-2 p-3 rounded-xl border text-sm ${round.status === 'active' ? 'border-indigo-300 bg-indigo-50' : 'border-slate-100 bg-slate-50'}`}>
                                <span className="font-bold">جولة {round.round_number}</span>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${round.status === 'active' ? 'bg-indigo-600 text-white' : round.status === 'closed' ? 'bg-slate-400 text-white' : 'bg-white text-slate-600 border'}`}>
                                    {roundStatusLabel(round.status)}
                                </span>
                                <span className="text-xs text-slate-500">
                                    {round.questions_count || 0} سؤال{round.uses_bank && ' (من البنك)'} · {round.questions_per_round} يظهر · {Math.round((round.time_limit_seconds || 900) / 60)} د
                                </span>
                                {round.scheduled_end_at && (
                                    <span className="flex items-center gap-1 text-xs text-indigo-600"><Clock size={12} />{new Date(round.scheduled_end_at).toLocaleString('ar-EG')}</span>
                                )}
                                <div className="flex gap-2 mr-auto">
                                    {round.status === 'draft' && (
                                        <>
                                            <input type="number" min={1} defaultValue={round.questions_per_round} onBlur={e => updateRoundSettings(comp, round.id, 'q', e.target.value)} className="w-14 text-xs border rounded px-2 py-1" title="عدد الأسئلة" />
                                            <input type="number" min={1} defaultValue={Math.round((round.time_limit_seconds || 900) / 60)} onBlur={e => updateRoundSettings(comp, round.id, 't', e.target.value)} className="w-14 text-xs border rounded px-2 py-1" title="دقائق" />
                                            <button onClick={() => openRoundEditor(comp, round)} className="text-xs font-bold text-indigo-600 px-2 py-1 bg-white rounded-lg border">أسئلة</button>
                                            <button onClick={() => activateRound(comp, round.id)} className="text-xs font-bold text-white px-3 py-1 bg-indigo-600 rounded-lg">تفعيل</button>
                                        </>
                                    )}
                                    {round.status !== 'draft' && (
                                        <button onClick={() => openRoundEditor(comp, round)} className="text-xs font-bold text-slate-500 px-2 py-1">عرض الأسئلة</button>
                                    )}
                                </div>
                            </div>
                        ))}
                        {!rounds.length && <p className="text-xs text-slate-400 text-center py-4">لا توجد جولات بعد</p>}
                    </div>
                )}
            </div>
        );
    };

    const renderStandingsTab = (comp) => {
        const compDetails = details[comp.id] || {};
        const participants = compDetails.standings || [];
        if (compDetails.loading_standings) return renderLoading();
        if (!participants.length) return <p className="text-sm text-slate-400 text-center py-6">لا يوجد مشتركون بعد</p>;

        return (
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead><tr className="text-slate-400 text-xs border-b">
                        <th className="text-right py-2 px-2">#</th>
                        <th className="text-right py-2 px-2">الطالب</th>
                        {comp.type === 'cup' && <th className="text-right py-2 px-2">المجموعة</th>}
                        <th className="text-right py-2 px-2">نقاط</th>
                        <th className="text-right py-2 px-2">الوقت</th>
                        <th className="text-right py-2 px-2">ف/ت/خ</th>
                    </tr></thead>
                    <tbody>
                        {participants.map((p, i) => (
                            <tr key={p.id} className="border-b border-slate-50">
                                <td className="py-2 px-2 font-bold">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                                <td className="py-2 px-2">
                                    {p.student_name}
                                    {p.direct_advance && <span className="mr-2 text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">متأهل مباشرة</span>}
                                </td>
                                {comp.type === 'cup' && <td className="py-2 px-2">{p.direct_advance ? '—' : (p.group_number || '—')}</td>}
                                <td className="py-2 px-2 font-extrabold text-indigo-600">{p.points}</td>
                                <td className="py-2 px-2 text-xs text-slate-500">{formatTime(p.total_time_seconds)}</td>
                                <td className="py-2 px-2 text-xs">{p.wins}/{p.draws}/{p.losses}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {/* Cup groups */}
                {comp.type === 'cup' && (() => {
                    const groups = [...new Set(participants.map(p => p.group_number).filter(g => g > 0))].sort();
                    if (!groups.length) return null;
                    return (
                        <div className="mt-4 space-y-3">
                            <p className="font-bold text-sm text-slate-600">المجموعات</p>
                            <div className="grid md:grid-cols-2 gap-3">
                                {groups.map(gn => (
                                    <div key={gn} className="bg-slate-50 rounded-xl p-3">
                                        <p className="font-bold text-sm mb-2">المجموعة {gn}</p>
                                        {participants.filter(p => p.group_number === gn)
                                            .sort((a, b) => b.points - a.points || (a.total_time_seconds || 0) - (b.total_time_seconds || 0))
                                            .map((p, i) => (
                                                <div key={p.id} className="flex justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                                                    <span>{i + 1}. {p.student_name}</span>
                                                    <span className="font-bold">{p.points}ن · {formatTime(p.total_time_seconds)}</span>
                                                </div>
                                            ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })()}
            </div>
        );
    };

    const renderMatchesTab = (comp) => {
        const compDetails = details[comp.id] || {};
        const matches = compDetails.matches || [];
        if (compDetails.loading_matches) return renderLoading();
        if (!matches.length) return <p className="text-sm text-slate-400 text-center py-6">لا توجد مباريات بعد</p>;

        return (
            <div className="space-y-2 max-h-96 overflow-y-auto">
                {sortMatches(matches).map(m => (
                    <button key={m.id} type="button" onClick={() => openMatchDetail(comp, m)}
                        className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm w-full text-right hover:ring-2 hover:ring-indigo-200 transition ${m.status === 'tie_pending' ? 'bg-rose-50 border border-rose-200' : m.status === 'partial' ? 'bg-indigo-50 border border-indigo-200' : 'bg-slate-50 border border-slate-100'}`}
                    >
                        <span>
                            {m.stage === 'knockout' && <span className="text-xs text-amber-600 ml-2">كأس R{m.knockout_round}</span>}
                            {m.group_number > 0 && <span className="text-xs text-slate-400 ml-2">م{m.group_number}</span>}
                            {m.player1_name} vs {m.player2_name}
                        </span>
                        <span className={`font-bold text-xs ${m.status === 'tie_pending' ? 'text-rose-600' : 'text-slate-500'}`}>
                            {m.status === 'completed' ? `${m.player1_score} - ${m.player2_score}${m.is_draw ? ' (تعادل)' : ''}`
                                : m.status === 'tie_pending' ? 'تعادل — اختر الفائز'
                                    : m.status === 'partial' ? 'جاري...'
                                        : m.status === 'bye' ? 'إعفاء' : 'لم تبدأ'}
                        </span>
                    </button>
                ))}
            </div>
        );
    };

    const renderBracketTab = (comp) => {
        const compDetails = details[comp.id] || {};
        if (compDetails.loading_bracket) return renderLoading();
        if (!compDetails.bracket) return <p className="text-sm text-slate-400 text-center py-6">الشجرة ستظهر بعد بدء مرحلة خروج المغلوب</p>;
        return (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 w-full overflow-hidden">
                <KnockoutBracket bracket={compDetails.bracket} />
                <p className="text-xs text-slate-400 text-center mt-2">اسحب يميناً لعرض الشجرة كاملة</p>
            </div>
        );
    };

    const renderSettingsModal = () => {
        if (!settingsModal) return null;
        const comp = settingsModal.comp;
        return (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
                    <div className="flex items-center justify-between p-4 border-b">
                        <h3 className="font-extrabold flex items-center gap-2"><Settings size={18} /> إعدادات المسابقة</h3>
                        <button onClick={() => setSettingsModal(null)}><X size={20} /></button>
                    </div>
                    <div className="p-5 space-y-4">
                        <div>
                            <label className="font-bold text-sm mb-1 block">عنوان المسابقة</label>
                            <input type="text" value={settingsForm.title} onChange={e => setSettingsForm(f => ({ ...f, title: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" placeholder={comp.type === 'cup' ? 'كأس' : 'دوري'} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="font-bold text-sm mb-1 block">أسئلة/جولة</label>
                                <input type="number" min={1} max={50} value={settingsForm.questions_per_round} onChange={e => setSettingsForm(f => ({ ...f, questions_per_round: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" />
                            </div>
                            <div>
                                <label className="font-bold text-sm mb-1 block">الوقت (دقيقة)</label>
                                <input type="number" min={1} max={180} value={settingsForm.time_limit_minutes} onChange={e => setSettingsForm(f => ({ ...f, time_limit_minutes: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" />
                            </div>
                        </div>
                        <label className="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={settingsForm.allow_show_answers} onChange={e => setSettingsForm(f => ({ ...f, allow_show_answers: e.target.checked }))} className="w-4 h-4 rounded" />
                            <span className="text-sm font-bold">إظهار الإجابات الصحيحة للطلاب</span>
                        </label>
                        <div className="border-t pt-4 space-y-3">
                            <label className="flex items-center gap-3 cursor-pointer">
                                <input type="checkbox" checked={settingsForm.schedule_enabled} onChange={e => setSettingsForm(f => ({ ...f, schedule_enabled: e.target.checked }))} className="w-4 h-4 rounded" />
                                <span className="text-sm font-bold flex items-center gap-2"><Clock size={15} /> الجدولة التلقائية للجولات</span>
                            </label>
                            {settingsForm.schedule_enabled && (
                                <div>
                                    <label className="font-bold text-sm mb-1 block">مدة كل جولة (ساعات)</label>
                                    <input type="number" min={1} max={720} value={settingsForm.round_duration_hours} onChange={e => setSettingsForm(f => ({ ...f, round_duration_hours: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" />
                                </div>
                            )}
                        </div>
                        <div className="flex gap-3 pt-2">
                            <button onClick={saveSettings} disabled={savingSettings} className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 text-white py-2.5 rounded-xl font-bold disabled:opacity-50">
                                {savingSettings ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} حفظ
                            </button>
                            <button onClick={() => setSettingsModal(null)} className="px-5 py-2.5 rounded-xl border font-bold text-slate-500">إلغاء</button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    /* ── bank inline tab ── */
    const renderBankTab = (comp) => {
        const compDetails = details[comp.id] || {};
        // load bank data into details when tab selected
        const bankData = compDetails.bank;
        const loadingB = compDetails.loading_bank;

        // If not loaded yet, trigger load
        if (!bankData && !loadingB) {
            loadCompDetails(comp.id, 'bank');
        }

        const count = Array.isArray(bankData) ? bankData.length : (bankData?.questions_count ?? 0);

        return (
            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-sm font-bold text-slate-700">بنك أسئلة المسابقة</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                            الجولات اللي مفيهاش أسئلة خاصة بتاخد من البنك تلقائياً عند التفعيل
                        </p>
                    </div>
                    <button onClick={() => openBank(comp)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                        <Database size={15} /> إدارة البنك
                    </button>
                </div>
                {loadingB ? renderLoading() : (
                    <div className={`rounded-xl p-4 border ${count > 0 ? 'bg-indigo-50 border-indigo-200' : 'bg-slate-50 border-slate-200'}`}>
                        <p className="font-extrabold text-2xl text-indigo-600">{count}</p>
                        <p className="text-sm text-slate-600 mt-1">سؤال في البنك</p>
                        {count === 0 && <p className="text-xs text-slate-400 mt-2">أضف أسئلة للبنك وستُستخدم تلقائياً في الجولات الجديدة</p>}
                    </div>
                )}
            </div>
        );
    };

    /* ═══════════════════════════════════════════
       MAIN COMPETITION CARD
    ═══════════════════════════════════════════ */
    const renderCompCard = (type, label) => {
        const raw = summaries[type];
        const compList = Array.isArray(raw) ? raw : (raw ? [raw] : []);
        if (!compList.length) {
            return (
                <div key={type} className="bg-white rounded-2xl border border-slate-100 p-6 text-center">
                    <Trophy className="mx-auto text-slate-300 mb-2" size={32} />
                    <p className="text-slate-500 font-bold mb-1">لا توجد مسابقة {label}</p>
                    <p className="text-xs text-slate-400">أنشئ مسابقة جديدة من الزر أعلاه</p>
                </div>
            );
        }

        const idx = Math.min(compIndex[type] ?? 0, compList.length - 1);
        const comp = compList[idx];

        const tab = getCompTab(comp.id);
        const compDetails = details[comp.id] || {};
        const overview = compDetails.overview || {};
        const roundLimits = overview?.round_limits;
        const finishCup = canFinishCup(comp, roundLimits);

        const TABS = [
            { key: 'rounds', label: 'الجولات', icon: <List size={14} /> },
            { key: 'standings', label: 'الترتيب', icon: <BarChart2 size={14} /> },
            { key: 'matches', label: 'المباريات', icon: <Shield size={14} /> },
            ...(type === 'cup' ? [{ key: 'bracket', label: 'الشجرة', icon: <Award size={14} /> }] : []),
            { key: 'bank', label: 'بنك الأسئلة', icon: <Database size={14} /> },
        ];

        return (
            <div key={`${type}-${idx}`} className="space-y-2">
            {/* multi-comp tab bar */}
            {compList.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                    {compList.map((c, i) => (
                        <button key={c.id} onClick={() => setCompIndex(prev => ({ ...prev, [type]: i }))}
                            className={`px-4 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap transition-all ${i === idx ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
                            {label} {i + 1}
                            {c.phase === 'finished' && <span className="mr-1 opacity-70">(منتهية)</span>}
                        </button>
                    ))}
                </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-4">
                {/* header */}
                <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                        <h3 className="font-extrabold text-[#0F172A] text-lg flex items-center gap-2">
                            <Trophy size={20} className="text-amber-500" /> {label}
                            {comp.phase === 'finished' && <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold">انتهت</span>}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            {comp.participants_count || 0} متنافس · {comp.rounds_count || 0} جولة ({comp.closed_rounds_count || 0} منتهية)
                            · {comp.questions_per_round || 5} سؤال/جولة · {Math.round((comp.time_limit_seconds || 900) / 60)} د
                        </p>
                        <p className="text-xs text-indigo-600 font-bold mt-0.5">
                            {phaseLabel(comp.phase)}
                            {comp.active_round && ` · الجولة ${comp.active_round.round_number} نشطة`}
                            {roundLimits && ` · ${roundLimits.current_rounds}/${roundLimits.max_rounds} جولات`}
                        </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <button onClick={() => toggleShowAnswers(comp)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${comp.allow_show_answers ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                            {comp.allow_show_answers ? <Eye size={13} /> : <EyeOff size={13} />}
                            {comp.allow_show_answers ? 'إظهار الإجابات' : 'إخفاء الإجابات'}
                        </button>
                        <button onClick={() => openSettings(comp)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-600 hover:bg-slate-50">
                            <Settings size={13} /> إعدادات
                        </button>
                        <button onClick={() => openBank(comp)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-200 text-indigo-600 hover:bg-indigo-50">
                            <Database size={13} /> بنك الأسئلة
                        </button>
                        <button onClick={() => deleteComp(comp)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-red-200 text-red-500 hover:bg-red-50">
                            <Trash2 size={13} /> حذف
                        </button>
                        <button onClick={async () => { await loadSummaries(); await loadCompDetails(comp.id, tab); }} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">
                            <RefreshCw size={13} />
                        </button>
                    </div>
                </div>

                {/* tabs */}
                <div className="flex gap-1 border-b pb-1">
                    {TABS.map(t => (
                        <button key={t.key} onClick={() => setCompTab(comp.id, t.key)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-bold transition-colors ${tab === t.key ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-50'}`}
                        >
                            {t.icon} {t.label}
                        </button>
                    ))}
                </div>

                {/* tab content */}
                <div>
                    {tab === 'rounds' && renderRoundsTab(comp)}
                    {tab === 'standings' && renderStandingsTab(comp)}
                    {tab === 'matches' && renderMatchesTab(comp)}
                    {tab === 'bracket' && renderBracketTab(comp)}
                    {tab === 'bank' && renderBankTab(comp)}
                </div>
            </div>
            </div>
        );
    };

    /* ═══════════════════════════════════════════
       ARCHIVE TAB
    ═══════════════════════════════════════════ */
    const renderArchiveTab = () => {
        if (loadingArchive) return renderLoading();
        if (!archived.length) return (
            <div className="text-center py-12 text-slate-400">
                <Trophy size={36} className="mx-auto mb-3 opacity-30" />
                <p>لا توجد مسابقات منتهية</p>
            </div>
        );
        return (
            <div className="space-y-3">
                {archived.map(comp => (
                    <div key={comp.id} className="bg-white rounded-xl border border-slate-100 p-4 flex items-start justify-between gap-3">
                        <div>
                            <div className="flex items-center gap-2">
                                <Trophy size={16} className="text-amber-400" />
                                <span className="font-bold text-sm">{comp.title || (comp.type === 'cup' ? 'كأس' : 'دوري')}</span>
                                <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold">منتهية</span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">
                                {comp.participants_count || 0} متنافس · {comp.rounds_count || 0} جولة
                                · {new Date(comp.created_at).toLocaleDateString('ar-EG')}
                            </p>
                        </div>
                        <button onClick={() => deleteComp(comp)} className="flex items-center gap-1 text-xs font-bold text-red-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 border border-red-100 shrink-0">
                            <Trash2 size={13} /> حذف
                        </button>
                    </div>
                ))}
            </div>
        );
    };

    /* ═══════════════════════════════════════════
       QUESTIONS EDITOR MODAL
    ═══════════════════════════════════════════ */
    const addQuestion = () => setEditQuestions(qs => [...(qs || []), { text: '', type: 'mcq', degree: 1, options: [{ text: '', is_correct: true }, { text: '', is_correct: false }] }]);
    const deleteQuestion = (idx) => setEditQuestions(qs => qs.filter((_, i) => i !== idx));
    const updateQuestionField = (qi, field, value) => setEditQuestions(qs => { const c = [...qs]; c[qi] = { ...c[qi], [field]: value }; return c; });
    const updateOption = (qi, oi, field, value) => setEditQuestions(qs => {
        const c = [...qs], options = [...(c[qi].options || [])];
        if (field === 'is_correct' && value) options.forEach((o, j) => { options[j] = { ...o, is_correct: j === oi }; });
        else options[oi] = { ...options[oi], [field]: value };
        c[qi] = { ...c[qi], options };
        return c;
    });
    const addOption = (qi) => setEditQuestions(qs => { const c = [...qs]; c[qi] = { ...c[qi], options: [...(c[qi].options || []), { text: '', is_correct: false }] }; return c; });
    const deleteOption = (qi, oi) => setEditQuestions(qs => {
        const c = [...qs], options = (c[qi].options || []).filter((_, j) => j !== oi);
        if (options.length && !options.some(o => o.is_correct)) options[0] = { ...options[0], is_correct: true };
        c[qi] = { ...c[qi], options: options.length >= 2 ? options : c[qi].options };
        return c;
    });

    const editorComp = summaries[activeType];

    /* ═══════════════════════════════════════════
       MAIN RENDER
    ═══════════════════════════════════════════ */
    if (loadingSummary) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-500" size={32} /></div>;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-xl font-extrabold text-[#0F172A]">المسابقات</h2>
                    <p className="text-sm text-slate-500">دوري أو كأس — إنشاء مسابقة جديدة يحذف القديمة من نفس النوع</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={loadSummaries} className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"><RefreshCw size={16} /></button>
                    <button onClick={() => { const next = !showForm; setShowForm(next); setForm(f => ({ ...f, type: activeType })); if (next) loadEnrolledIds(activeType); }}
                        className="flex items-center gap-2 bg-[#0F172A] text-white px-5 py-2.5 rounded-xl font-bold hover:bg-slate-800">
                        <Plus size={18} /> إضافة مسابقة
                    </button>
                </div>
            </div>

            {/* Create Form */}
            {showForm && (
                <div className="bg-white rounded-2xl border-2 border-indigo-100 p-6 space-y-5">
                    <h3 className="font-extrabold text-lg">مسابقة جديدة</h3>
                    <div className="flex gap-3">
                        {['league', 'cup'].map(t => (
                            <button key={t} onClick={() => { setForm(f => ({ ...f, type: t, student_ids: [] })); loadEnrolledIds(t); }}
                                className={`px-5 py-2 rounded-xl font-bold border-2 transition-all ${form.type === t ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}>
                                {t === 'league' ? 'دوري' : 'كأس (مجموعات)'}
                            </button>
                        ))}
                    </div>
                    <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl">بعد اختيار الطلاب، أضف أسئلة كل جولة على حدة ثم فعّل الجولة.</p>

                    {/* students picker */}
                    <div>
                        <label className="font-bold text-sm flex items-center gap-2 mb-2"><Users size={16} /> اختيار الطلاب</label>
                        <div className="rounded-xl border-2 border-slate-200 bg-slate-50/50 overflow-hidden">
                            <div className="p-3 border-b border-slate-200 bg-white">
                                <div className="relative">
                                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                                    <input type="text" placeholder="بحث بالاسم أو البريد..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)}
                                        className="w-full pr-10 pl-4 py-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400" />
                                </div>
                                <div className="flex items-center justify-between mt-2 gap-2 flex-wrap">
                                    <p className="text-xs text-slate-500">
                                        {studentSearch.trim() ? `${filteredStudents.length} نتيجة · ${filteredSelectedCount} محدد` : `${students.length} طالب · ${form.student_ids.length} محدد`}
                                    </p>
                                    {filteredStudents.length > 0 && (
                                        <button type="button" onClick={() => toggleAllFiltered(!allFilteredSelected)}
                                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg hover:bg-indigo-50">
                                            {allFilteredSelected ? 'إلغاء تحديد المعروض' : 'تحديد كل المعروض'}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="max-h-64 overflow-y-auto bg-white">
                                {filteredStudents.length === 0 ? (
                                    <p className="text-sm text-slate-400 text-center py-8">{students.length === 0 ? 'لا يوجد طلاب مشتركين' : 'لا توجد نتائج مطابقة'}</p>
                                ) : filteredStudents.map(s => {
                                    const selected = form.student_ids.includes(s.id);
                                    return (
                                        <label key={s.id} className={`flex items-center gap-3 px-4 py-3 cursor-pointer border-b border-slate-100 last:border-b-0 transition-colors ${selected ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                                            <input type="checkbox" checked={selected} onChange={() => toggleStudent(s.id)} className="w-4 h-4 rounded border-slate-300 text-indigo-600 shrink-0" />
                                            <div className="flex-1 min-w-0 text-right">
                                                <p className="text-sm font-semibold text-slate-800 truncate">{s.name}</p>
                                                {s.email && <p className="text-xs text-slate-400 truncate mt-0.5">{s.email}</p>}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                            <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 text-xs text-slate-500 flex items-center justify-between flex-wrap gap-1">
                                <span>محدد: <span className="font-bold text-indigo-600">{form.student_ids.length}</span> من {filteredStudents.length} متاح</span>
                                {(enrolledIds[form.type]?.size ?? 0) > 0 && (
                                    <span className="text-amber-600 font-bold">{enrolledIds[form.type].size} مشارك بالفعل في {form.type === 'cup' ? 'الكأس' : 'الدوري'} — مخفيين</span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        <div>
                            <label className="font-bold text-sm mb-2 block">عدد أسئلة كل جولة</label>
                            <input type="number" min={1} max={50} value={form.questions_per_round} onChange={e => setForm(f => ({ ...f, questions_per_round: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" />
                        </div>
                        <div>
                            <label className="font-bold text-sm mb-2 block">الوقت الأقصى (دقيقة)</label>
                            <input type="number" min={1} max={180} value={form.time_limit_minutes} onChange={e => setForm(f => ({ ...f, time_limit_minutes: e.target.value }))} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm" />
                        </div>
                    </div>
                    <div className="flex gap-3">
                        <button onClick={handleCreate} disabled={creating} className="bg-indigo-600 text-white px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 disabled:opacity-50">
                            {creating ? <Loader2 className="animate-spin" size={16} /> : <Trophy size={16} />} إنشاء المسابقة
                        </button>
                        <button onClick={() => setShowForm(false)} className="px-6 py-2.5 rounded-xl border font-bold text-slate-500">إلغاء</button>
                    </div>
                </div>
            )}

            {/* Main tabs: active / archive */}
            <div className="flex gap-2 border-b pb-2">
                <button onClick={() => setMainTab('active')} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold text-sm transition-colors ${mainTab === 'active' ? 'bg-[#0F172A] text-white' : 'text-slate-500 hover:bg-slate-50'}`}>
                    <Trophy size={15} /> النشطة
                </button>
                <button onClick={() => setMainTab('archive')} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold text-sm transition-colors ${mainTab === 'archive' ? 'bg-[#0F172A] text-white' : 'text-slate-500 hover:bg-slate-50'}`}>
                    <Trophy size={15} /> المنتهية
                </button>
            </div>

            {mainTab === 'active' && (
                <>
                    {/* type sub-tabs */}
                    <div className="flex gap-2">
                        {['league', 'cup'].map(t => (
                            <button key={t} onClick={() => setActiveType(t)}
                                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold text-sm transition-colors ${activeType === t ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-50 border border-slate-200'}`}>
                                {t === 'league' ? 'الدوري' : 'الكأس'}
                            </button>
                        ))}
                    </div>

                    <div className="space-y-4">
                        {renderCompCard(activeType, activeType === 'league' ? 'مسابقة الدوري' : 'مسابقة الكأس')}
                    </div>
                </>
            )}

            {mainTab === 'archive' && renderArchiveTab()}

            {/* ── MODALS ── */}

            {/* Settings Modal */}
            {renderSettingsModal()}

            {/* Bank Modal */}
            {bankModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between p-4 border-b">
                            <div>
                                <h3 className="font-extrabold flex items-center gap-2"><Database size={18} /> بنك أسئلة المسابقة</h3>
                                <p className="text-xs text-slate-400 mt-0.5">الجولات بدون أسئلة خاصة تاخد من البنك تلقائياً</p>
                            </div>
                            <button onClick={() => setBankModal(null)}><X size={20} /></button>
                        </div>

                        {/* copy from exam to bank — collapsible */}
                        <div className="border-b">
                            <button type="button" onClick={() => setBankCopyOpen(o => !o)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 transition-colors">
                                <span className="flex items-center gap-2"><Copy size={13} /> نسخ من امتحان للبنك</span>
                                {bankCopyOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                            {bankCopyOpen && <div className="p-4 bg-slate-50 space-y-3">
                            <div className="max-h-48 overflow-y-auto space-y-3 pr-1" dir="rtl">
                                {courseExamsByUnit.length > 0 && courseExamsByUnit.map(group => {
                                    const ids = group.exams.map(ex => ex.id);
                                    const allSel = ids.length > 0 && ids.every(id => bankCopyExamForm.lesson.includes(id));
                                    return (
                                        <div key={`bunit-${group.unit_id}`} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-100/80 border-b border-slate-200">
                                                <p className="text-xs font-extrabold text-slate-700 truncate">{group.unit_title} <span className="text-slate-400">({group.exams.length})</span></p>
                                                <button type="button" onClick={() => setBankCopyExamForm(f => { const rem = new Set(ids); return allSel ? { ...f, lesson: f.lesson.filter(id => !rem.has(id)) } : { ...f, lesson: [...new Set([...f.lesson, ...ids])] }; })}
                                                    className="text-[11px] font-black text-indigo-600 px-2 py-0.5 rounded hover:bg-indigo-50">{allSel ? 'إلغاء الكل' : 'تحديد الكل'}</button>
                                            </div>
                                            <div className="grid grid-cols-2 gap-1.5 p-2">
                                                {group.exams.map(ex => (
                                                    <label key={ex.id} className="flex items-center gap-2 text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/40">
                                                        <input type="checkbox" className="rounded border-slate-300 text-indigo-600" checked={bankCopyExamForm.lesson.includes(ex.id)}
                                                            onChange={() => setBankCopyExamForm(f => ({ ...f, lesson: f.lesson.includes(ex.id) ? f.lesson.filter(x => x !== ex.id) : [...f.lesson, ex.id] }))} />
                                                        <span className="font-medium text-slate-700 truncate">{ex.title}</span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                                {(availableExams.standalone_exams || []).length > 0 && (
                                    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                        <p className="text-xs font-extrabold text-slate-700 px-3 py-2 bg-slate-100/80 border-b border-slate-200">امتحانات مستقلة</p>
                                        <div className="grid grid-cols-2 gap-1.5 p-2">
                                            {(availableExams.standalone_exams || []).map(ex => (
                                                <label key={ex.id} className="flex items-center gap-2 text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/40">
                                                    <input type="checkbox" className="rounded border-slate-300 text-indigo-600" checked={bankCopyExamForm.standalone.includes(ex.id)}
                                                        onChange={() => setBankCopyExamForm(f => ({ ...f, standalone: f.standalone.includes(ex.id) ? f.standalone.filter(x => x !== ex.id) : [...f.standalone, ex.id] }))} />
                                                    <span className="font-medium text-slate-700 truncate">{ex.title}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {courseExamsByUnit.length === 0 && !(availableExams.standalone_exams || []).length && (
                                    <p className="text-xs text-slate-400">لا توجد امتحانات للنسخ</p>
                                )}
                            </div>
                            <button type="button" onClick={appendExamsToBank}
                                className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1">
                                <ClipboardPaste size={13} /> نسخ المحدد للبنك
                            </button>
                            </div>}
                        </div>

                        {/* AI question generation for bank */}
                        <div className="p-4 border-b">
                            {renderAiPanel('bank')}
                        </div>

                        {/* bank questions list */}
                        <div className="overflow-y-auto flex-1 p-4 space-y-5">
                            {loadingBank ? renderLoading() : (
                                <>
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-bold text-slate-600">{bankQuestions.length} سؤال في البنك</p>
                                        <button onClick={addBankQuestion} className="flex items-center gap-1.5 text-sm font-bold text-indigo-600 px-3 py-1.5 rounded-lg hover:bg-indigo-50 border border-indigo-200">
                                            <Plus size={15} /> إضافة سؤال
                                        </button>
                                    </div>
                                    {bankQuestions.map((q, qi) => (
                                        <div key={qi} className="border-2 border-slate-100 rounded-2xl p-4 space-y-3 bg-slate-50/50">
                                            <div className="flex items-start gap-3">
                                                <span className="shrink-0 w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-black">{qi + 1}</span>
                                                <textarea className="flex-1 min-h-[64px] border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-white resize-y focus:outline-none focus:ring-2 focus:ring-indigo-500/30" value={q.text} onChange={e => updateBankQuestionField(qi, 'text', e.target.value)} placeholder="نص السؤال..." rows={2} />
                                                <button type="button" onClick={() => deleteBankQuestion(qi)} className="shrink-0 p-2 text-red-400 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                            </div>
                                            <div className="pr-10 space-y-2">
                                                {(q.options || []).map((o, oi) => (
                                                    <div key={oi} className={`flex items-start gap-2 p-2.5 rounded-xl border-2 bg-white ${o.is_correct ? 'border-emerald-400 bg-emerald-50/60' : 'border-slate-200'}`}>
                                                        <label className="flex items-center gap-1.5 shrink-0 pt-1.5 cursor-pointer">
                                                            <input type="radio" name={`bcorrect-${qi}`} checked={!!o.is_correct} onChange={() => updateBankOption(qi, oi, 'is_correct', true)} className="w-3.5 h-3.5 text-emerald-600" />
                                                            <span className={`text-[11px] font-bold ${o.is_correct ? 'text-emerald-700' : 'text-slate-400'}`}>{o.is_correct ? '✓' : ''}</span>
                                                        </label>
                                                        <textarea className="flex-1 min-h-[36px] border border-slate-200 rounded-lg px-2.5 py-2 text-sm bg-white resize-y focus:outline-none" value={o.text ?? ''} onChange={e => updateBankOption(qi, oi, 'text', e.target.value)} placeholder={`اختيار ${oi + 1}`} rows={1} />
                                                        <button type="button" onClick={() => deleteBankOption(qi, oi)} disabled={(q.options || []).length <= 2} className="shrink-0 p-1.5 text-slate-400 hover:text-red-500 rounded disabled:opacity-30"><Trash2 size={14} /></button>
                                                    </div>
                                                ))}
                                                <button type="button" onClick={() => addBankOption(qi)} className="text-xs font-bold text-indigo-500 hover:text-indigo-700 px-1 py-0.5">+ اختيار</button>
                                            </div>
                                        </div>
                                    ))}
                                    {bankQuestions.length === 0 && (
                                        <div className="text-center py-8 text-slate-400">
                                            <Database size={32} className="mx-auto mb-2 opacity-30" />
                                            <p className="text-sm">البنك فارغ — أضف أسئلة أو انسخ من امتحان</p>
                                        </div>
                                    )}
                                    <button onClick={addBankQuestion} className="w-full py-2 border-2 border-dashed rounded-xl text-sm font-bold text-indigo-600">+ سؤال جديد</button>
                                </>
                            )}
                        </div>
                        <div className="p-4 border-t flex gap-3">
                            <button onClick={saveBank} disabled={savingBank} className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold disabled:opacity-50">
                                {savingBank ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} حفظ البنك
                            </button>
                            <button onClick={() => setBankModal(null)} className="px-5 py-2.5 rounded-xl border font-bold text-slate-500">إغلاق</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Questions Editor */}
            {editQuestions && editorComp && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
                        <div className="flex items-center justify-between p-4 border-b">
                            <h3 className="font-extrabold">أسئلة الجولة (لا تؤثر على الامتحان الأصلي)</h3>
                            <button onClick={() => { setEditQuestions(null); setEditRoundId(null); setEditCompId(null); }}><X size={20} /></button>
                        </div>
                        {/* copy from exam — collapsible */}
                        <div className="border-b">
                            <button type="button" onClick={() => setRoundCopyOpen(o => !o)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 transition-colors">
                                <span className="flex items-center gap-2"><Copy size={13} /> نسخ من امتحان لهذه الجولة</span>
                                {roundCopyOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                            {roundCopyOpen && <div className="p-4 bg-slate-50 space-y-3">
                            <div className="max-h-64 overflow-y-auto space-y-4 pr-1" dir="rtl">
                                {courseExamsByUnit.length > 0 && (
                                    <div className="space-y-3">
                                        <p className="text-[11px] font-bold text-slate-500">امتحانات المنهج (حسب الوحدة)</p>
                                        {courseExamsByUnit.map(group => {
                                            const ids = group.exams.map(ex => ex.id);
                                            const allSelected = ids.length > 0 && ids.every(id => copyExamForm.lesson.includes(id));
                                            return (
                                                <div key={`unit-${group.unit_id}`} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                                    <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-100/80 border-b border-slate-200">
                                                        <p className="text-sm font-extrabold text-slate-800 truncate">{group.unit_title}<span className="text-[11px] font-bold text-slate-400 mr-2">({group.exams.length})</span></p>
                                                        <button type="button" onClick={() => setCopyExamForm(f => { const remove = new Set(ids); return allSelected ? { ...f, lesson: f.lesson.filter(id => !remove.has(id)) } : { ...f, lesson: [...new Set([...f.lesson, ...ids])] }; })}
                                                            className="shrink-0 text-[11px] font-black text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg hover:bg-indigo-50">
                                                            {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                                                        </button>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5">
                                                        {group.exams.map(ex => (
                                                            <label key={`lesson-${ex.id}`} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-2 text-xs cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/40">
                                                                <input type="checkbox" className="mt-0.5 rounded border-slate-300 text-indigo-600" checked={copyExamForm.lesson.includes(ex.id)}
                                                                    onChange={() => setCopyExamForm(f => ({ ...f, lesson: f.lesson.includes(ex.id) ? f.lesson.filter(x => x !== ex.id) : [...f.lesson, ex.id] }))} />
                                                                <span className="font-medium text-slate-700 leading-snug">{ex.title}{ex.questions_count != null && <span className="block text-[10px] text-slate-400 font-bold mt-0.5">{ex.questions_count} سؤال</span>}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                                {(availableExams.standalone_exams || []).length > 0 && (
                                    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                        <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-100/80 border-b border-slate-200">
                                            <p className="text-sm font-extrabold text-slate-800">امتحانات مستقلة</p>
                                            <button type="button" onClick={() => { const ids = (availableExams.standalone_exams || []).map(ex => ex.id); const allSel = ids.every(id => copyExamForm.standalone.includes(id)); setCopyExamForm(f => allSel ? { ...f, standalone: f.standalone.filter(id => !ids.includes(id)) } : { ...f, standalone: [...new Set([...f.standalone, ...ids])] }); }}
                                                className="shrink-0 text-[11px] font-black text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg hover:bg-indigo-50">
                                                {(availableExams.standalone_exams || []).every(ex => copyExamForm.standalone.includes(ex.id)) ? 'إلغاء الكل' : 'تحديد الكل'}
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5">
                                            {(availableExams.standalone_exams || []).map(ex => (
                                                <label key={`standalone-${ex.id}`} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-2 text-xs cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/40">
                                                    <input type="checkbox" className="mt-0.5 rounded border-slate-300 text-indigo-600" checked={copyExamForm.standalone.includes(ex.id)}
                                                        onChange={() => setCopyExamForm(f => ({ ...f, standalone: f.standalone.includes(ex.id) ? f.standalone.filter(x => x !== ex.id) : [...f.standalone, ex.id] }))} />
                                                    <span className="font-medium text-slate-700 leading-snug">{ex.title}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {courseExamsByUnit.length === 0 && (availableExams.standalone_exams || []).length === 0 && (
                                    <p className="text-xs text-slate-400 py-2">لا توجد امتحانات متاحة للنسخ</p>
                                )}
                            </div>
                            <button type="button" onClick={() => copyExamToRound(editorComp)} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">
                                نسخ المحدد للجولة
                            </button>
                            </div>}
                        </div>
                        {/* AI question generation */}
                        <div className="p-4 border-b">
                            {renderAiPanel('round')}
                        </div>
                        {/* questions list */}
                        <div className="overflow-y-auto flex-1 p-4 space-y-5">
                            {editQuestions.map((q, qi) => (
                                <div key={qi} className="border-2 border-slate-100 rounded-2xl p-5 space-y-4 bg-slate-50/50">
                                    <div className="flex items-start gap-3">
                                        <span className="shrink-0 w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-black">{qi + 1}</span>
                                        <textarea className="flex-1 min-h-[72px] w-full border border-slate-200 rounded-xl px-4 py-3 text-sm bg-white resize-y focus:outline-none focus:ring-2 focus:ring-indigo-500/30" value={q.text} onChange={e => updateQuestionField(qi, 'text', e.target.value)} placeholder="نص السؤال..." rows={2} />
                                        <button type="button" onClick={() => deleteQuestion(qi)} className="shrink-0 p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={18} /></button>
                                    </div>
                                    <div className="pr-11 space-y-3">
                                        <p className="text-xs font-bold text-slate-500">الاختيارات — حدّد الإجابة الصحيحة</p>
                                        {(q.options || []).map((o, oi) => (
                                            <div key={oi} className={`flex items-start gap-3 p-3 rounded-xl border-2 bg-white transition-colors ${o.is_correct ? 'border-emerald-400 bg-emerald-50/60' : 'border-slate-200'}`}>
                                                <label className="flex items-center gap-2 shrink-0 pt-2 cursor-pointer">
                                                    <input type="radio" name={`correct-${qi}`} checked={!!o.is_correct} onChange={() => updateOption(qi, oi, 'is_correct', true)} className="w-4 h-4 text-emerald-600" />
                                                    <span className={`text-xs font-bold whitespace-nowrap ${o.is_correct ? 'text-emerald-700' : 'text-slate-400'}`}>{o.is_correct ? '✓ صح' : 'اختيار'}</span>
                                                </label>
                                                <textarea className="flex-1 min-w-0 w-full min-h-[44px] border border-slate-200 rounded-lg px-3 py-2.5 text-sm bg-white resize-y focus:outline-none" value={o.text ?? ''} onChange={e => updateOption(qi, oi, 'text', e.target.value)} placeholder={`نص الاختيار ${oi + 1}...`} rows={2} />
                                                <button type="button" onClick={() => deleteOption(qi, oi)} disabled={(q.options || []).length <= 2} className="shrink-0 p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"><Trash2 size={16} /></button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => addOption(qi)} className="flex items-center gap-2 text-sm font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1">
                                            <Plus size={16} /> إضافة اختيار
                                        </button>
                                    </div>
                                </div>
                            ))}
                            <button onClick={addQuestion} className="w-full py-2 border-2 border-dashed rounded-xl text-sm font-bold text-indigo-600">+ إضافة سؤال</button>
                        </div>
                        <div className="p-4 border-t flex gap-3">
                            <button onClick={saveQuestions} disabled={saving} className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2 rounded-xl font-bold">
                                {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} حفظ
                            </button>
                            <button onClick={() => { setEditQuestions(null); setEditRoundId(null); setEditCompId(null); }} className="px-5 py-2 rounded-xl border font-bold">إلغاء</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Match Detail Modal */}
            {matchDetail && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="font-extrabold text-lg text-slate-800">تفاصيل المباراة</h3>
                                {matchDetail.data?.match?.stage === 'knockout' && (
                                    <p className="text-xs text-amber-600 font-bold">كأس · جولة {matchDetail.data.match.knockout_round}</p>
                                )}
                            </div>
                            <button onClick={() => { setMatchDetail(null); setAnswersView(null); }} className="text-slate-400 hover:text-slate-600 font-bold px-2">✕</button>
                        </div>
                        {answersView ? (
                            <div className="space-y-4">
                                <button onClick={() => setAnswersView(null)} className="text-sm font-bold text-indigo-600">← رجوع للمباراة</button>
                                <h4 className="font-bold text-slate-700">إجابات {answersView.playerName}</h4>
                                {answersView.rounds.length === 0 ? <p className="text-sm text-slate-500">لا توجد إجابات مسجّلة</p>
                                    : answersView.rounds.map(r => (
                                        <div key={r.round_number} className="border border-slate-200 rounded-xl p-4 space-y-3">
                                            <p className="font-bold text-sm text-indigo-600">الجولة {r.round_number} — {r.submission.score}/{r.submission.total_mark} · {formatTime(r.submission.time_taken_seconds)}</p>
                                            {(r.submission.answers || []).map((a, i) => (
                                                <div key={i} className={`p-3 rounded-lg text-sm ${a.is_correct ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'}`}>
                                                    <p className="font-bold text-slate-800 mb-1">{i + 1}. {a.question_text}</p>
                                                    <p className="text-slate-600">اختيار الطالب: <span className="font-bold">{a.selected_option_text || '—'}</span></p>
                                                    <p className="text-slate-600">الإجابة الصحيحة: <span className="font-bold text-emerald-700">{a.correct_option_text || '—'}</span></p>
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                            </div>
                        ) : (
                            <>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    {['player1', 'player2'].map(pk => (
                                        <div key={pk} className="bg-slate-50 rounded-xl p-4 text-center">
                                            <p className="font-extrabold text-slate-800">{matchDetail.data?.match?.[`${pk}_name`]}</p>
                                            <p className="text-2xl font-black text-indigo-600 my-1">{matchDetail.data?.match?.[`${pk}_score`] ?? 0}</p>
                                            <p className="text-xs text-slate-500">{formatTime(matchDetail.data?.match?.[`${pk}_time_seconds`])}</p>
                                            <button onClick={() => showPlayerAnswers(pk, matchDetail.data?.match?.[`${pk}_name`])} className="mt-3 w-full py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold">عرض الإجابات</button>
                                        </div>
                                    ))}
                                </div>
                                <p className="text-xs text-slate-400 text-center">كل سؤال = درجة واحدة في المسابقات</p>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Tie Modal */}
            {tieModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
                        <h3 className="font-extrabold text-lg text-rose-800">اختيار الفائز — تعادل في خروج المغلوب</h3>
                        <p className="text-sm text-slate-600">تعادل اللاعبان في النقاط ووقت التسليم. اختر من يتأهل.</p>
                        {tieModal.ties.map(t => (
                            <div key={t.match_id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                                <p className="text-sm font-bold text-center text-slate-700">
                                    {t.player1_name} ({t.player1_score}ن · {formatTime(t.player1_time_seconds)})
                                    <span className="text-slate-400 mx-2">vs</span>
                                    {t.player2_name} ({t.player2_score}ن · {formatTime(t.player2_time_seconds)})
                                </p>
                                <div className="flex gap-2">
                                    <button onClick={() => pickKnockoutWinner(tieModal.compId, t.match_id, t.player1_id)} className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">{t.player1_name}</button>
                                    <button onClick={() => pickKnockoutWinner(tieModal.compId, t.match_id, t.player2_id)} className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">{t.player2_name}</button>
                                </div>
                            </div>
                        ))}
                        <button onClick={() => setTieModal(null)} className="w-full py-2 rounded-xl border font-bold text-slate-600">إغلاق</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CourseCompetitionPanel;
