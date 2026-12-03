import { useState, useEffect } from 'react';
import api from '../api/axios';
import { Megaphone, Loader2, Check, Trash2, AlertCircle, Smartphone } from 'lucide-react';

const MAX_LENGTH = 2000;

/**
 * Turns an axios failure into something the person reading it can act on.
 *
 * A 404 here means one specific thing: the announcement endpoints are not on
 * the server yet, i.e. the backend has not been republished since they were
 * added. Saying "something went wrong" would send the teacher looking for a
 * problem that is not theirs.
 */
function describe(err) {
    const code = err?.response?.status;
    if (code === 404) {
        return 'الـ endpoint مش موجود على السيرفر — الباك إند محتاج يترفع تاني.';
    }
    if (code === 401 || code === 403) {
        return 'الصلاحية مرفوضة. اعمل تسجيل خروج ودخول تاني.';
    }
    if (code === 500) {
        return 'خطأ في السيرفر — غالباً عمود Announcement لسه مضافش للداتابيز.';
    }
    if (!err?.response) {
        return 'مفيش اتصال بالسيرفر.';
    }
    return `السيرفر رجّع ${code}.`;
}

/**
 * The teacher's announcement.
 *
 * Deliberately singular: there is exactly one announcement per teacher, and
 * saving replaces it. No list, no ids, no create/delete flow — the teacher
 * edits the text and saves.
 *
 * Students see it on the app's home screen as a single line with an
 * ellipsis, and tap it to read the whole thing. The preview on the right
 * mirrors that, so the teacher can see how much of their text shows up
 * before they save.
 */
const Announcement = () => {
    const [text, setText] = useState('');
    const [savedText, setSavedText] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState(null);      // 'saved' | 'error'
    const [errorText, setErrorText] = useState('');

    useEffect(() => {
        fetchAnnouncement();
    }, []);

    const fetchAnnouncement = async () => {
        setLoading(true);
        try {
            const res = await api.get('/teacher/announcement');
            const value = res.data?.data?.announcement ?? '';
            setText(value);
            setSavedText(value);
        } catch (err) {
            console.error('Error fetching announcement:', err);
            setStatus('error');
            setErrorText(describe(err));
        } finally {
            setLoading(false);
        }
    };

    const save = async (value) => {
        setSaving(true);
        setStatus(null);
        try {
            const res = await api.put('/teacher/announcement', { announcement: value });
            const stored = res.data?.data?.announcement ?? value;
            setText(stored);
            setSavedText(stored);
            setStatus('saved');
            setTimeout(() => setStatus(null), 2500);
        } catch (err) {
            console.error('Error saving announcement:', err);
            setStatus('error');
            setErrorText(describe(err));
        } finally {
            setSaving(false);
        }
    };

    const handleSave = (e) => {
        e.preventDefault();
        save(text.trim());
    };

    const handleClear = () => {
        if (!window.confirm('هتشيل الإعلان خالص؟ الطلبة مش هيشوفوا حاجة على الهوم.')) return;
        setText('');
        save('');
    };

    const dirty = text.trim() !== savedText.trim();
    const remaining = MAX_LENGTH - text.length;

    return (
        <div className="p-8 space-y-8 min-h-screen bg-[#F8FAFC]" dir="rtl">
            <div className="flex justify-between items-start flex-wrap gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold text-[#0F172A]">الإعلان</h1>
                    <p className="text-[#64748B] mt-1">
                        إعلان واحد يظهر لطلبتك على الصفحة الرئيسية في التطبيق.
                    </p>
                </div>

                {savedText.trim() ? (
                    <span className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-xl text-sm font-bold border border-emerald-100">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        ظاهر للطلبة
                    </span>
                ) : (
                    <span className="flex items-center gap-2 bg-[#F1F5F9] text-[#64748B] px-4 py-2 rounded-xl text-sm font-bold border border-[#E2E8F0]">
                        <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
                        مفيش إعلان حالياً
                    </span>
                )}
            </div>

            {loading ? (
                <div className="bg-white rounded-[32px] border border-[#E2E8F0] shadow-sm py-32 flex flex-col items-center gap-4">
                    <Loader2 className="animate-spin text-indigo-600" size={40} />
                    <p className="text-[#64748B] font-medium">جاري تحميل الإعلان...</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
                    {/* ── editor ── */}
                    <form
                        onSubmit={handleSave}
                        className="xl:col-span-2 bg-white rounded-[32px] border border-[#E2E8F0] shadow-sm p-8 space-y-6"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 shrink-0">
                                <Megaphone size={24} />
                            </div>
                            <div>
                                <p className="font-bold text-[#0F172A] text-lg">نص الإعلان</p>
                                <p className="text-sm text-[#94A3B8]">
                                    اكتب اللي عاوز الطلبة يقروه. الحفظ بيستبدل الإعلان القديم.
                                </p>
                            </div>
                        </div>

                        <textarea
                            value={text}
                            onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
                            rows={10}
                            placeholder="مثال: امتحان الوحدة التانية يوم الخميس الساعة ٦ مساءً، وبرجاء مراجعة فيديو المراجعة قبله."
                            className="w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-[#0F172A] leading-relaxed outline-none transition-all focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-50 resize-y"
                        />

                        <div className="flex items-center justify-between flex-wrap gap-4">
                            <span
                                className={`text-sm font-medium ${
                                    remaining < 100 ? 'text-amber-600' : 'text-[#94A3B8]'
                                }`}
                            >
                                {text.length} / {MAX_LENGTH} حرف
                            </span>

                            <div className="flex items-center gap-3">
                                {savedText.trim() && (
                                    <button
                                        type="button"
                                        onClick={handleClear}
                                        disabled={saving}
                                        className="px-5 py-3 rounded-xl font-bold text-[#64748B] bg-[#F1F5F9] hover:text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2 disabled:opacity-50"
                                    >
                                        <Trash2 size={18} /> مسح الإعلان
                                    </button>
                                )}

                                <button
                                    type="submit"
                                    disabled={saving || !dirty}
                                    className="bg-indigo-900 text-white px-7 py-3 rounded-xl font-bold flex items-center gap-2 transition-all hover:bg-indigo-800 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {saving ? (
                                        <>
                                            <Loader2 size={18} className="animate-spin" /> جاري الحفظ...
                                        </>
                                    ) : (
                                        <>
                                            <Check size={18} /> حفظ الإعلان
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {status === 'saved' && (
                            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl px-4 py-3 text-sm font-bold">
                                <Check size={18} /> تم الحفظ — الطلبة هيشوفوه أول ما يفتحوا التطبيق.
                            </div>
                        )}
                        {status === 'error' && (
                            <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm font-bold">
                                <AlertCircle size={18} />
                                <span>{errorText || 'حصلت مشكلة. جرّب تاني.'}</span>
                            </div>
                        )}
                    </form>

                    {/* ── preview: how it looks in the app ── */}
                    <div className="bg-white rounded-[32px] border border-[#E2E8F0] shadow-sm p-8 space-y-5">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#F1F5F9] rounded-xl flex items-center justify-center text-[#64748B]">
                                <Smartphone size={20} />
                            </div>
                            <p className="font-bold text-[#0F172A]">شكله في التطبيق</p>
                        </div>

                        <div className="rounded-2xl bg-gradient-to-bl from-[#5D12D2] to-[#8D42EF] p-5">
                            <div className="bg-white rounded-2xl p-4 shadow-lg">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                                        <Megaphone size={18} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-indigo-600 mb-1">إعلان</p>
                                        <p className="text-sm text-[#0F172A] truncate">
                                            {text.trim() || 'مفيش إعلان حالياً'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <p className="text-sm text-[#64748B] leading-relaxed">
                            الطالب يشوف سطر واحد بنقط في آخره لو النص أطول، ولما يدوس عليه
                            يفتح النص كامل.
                        </p>

                        {!savedText.trim() && !text.trim() && (
                            <p className="text-xs text-[#94A3B8] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 leading-relaxed">
                                لو سيبت الإعلان فاضي، الكارت مش بيظهر للطالب خالص.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Announcement;
