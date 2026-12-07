import { useState, useEffect } from 'react';
import api from '../api/axios';
import {
    Medal, Loader2, RotateCcw, ChevronRight, ChevronLeft, Trophy,
    Video, FileText, HelpCircle
} from 'lucide-react';

const PER_PAGE = 50;

/**
 * Course leaderboard for the teacher.
 *
 * The students' leaderboard endpoint is scoped to the enrolled student, so
 * this reads the teacher-side one, which only serves courses the caller
 * actually teaches.
 *
 * Paged rather than "all students": a busy course ranks hundreds, and the
 * teacher is looking at the top of the list, not scrolling to the end.
 */
const CourseLeaderboardPanel = ({ courseId }) => {
    const [rows, setRows] = useState([]);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        fetchLeaderboard();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [courseId, page]);

    const fetchLeaderboard = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(`/teacher/courses/${courseId}/leaderboard`, {
                params: { page, pageSize: PER_PAGE }
            });
            setRows(res.data?.data || []);
            setLastPage(res.data?.pagination?.last_page || 1);
            setTotal(res.data?.pagination?.total || 0);
        } catch (err) {
            console.error('Error fetching leaderboard:', err);
            setError(
                err?.response?.status === 404
                    ? 'الـ endpoint مش موجود على السيرفر — الباك إند محتاج يترفع.'
                    : (err?.response?.data?.message || 'حصلت مشكلة في تحميل لوحة الصدارة.')
            );
        } finally {
            setLoading(false);
        }
    };

    // Gold / silver / bronze for the top three, neutral for everyone else.
    const rankStyle = (rank) => {
        if (rank === 1) return 'bg-amber-50 text-amber-700 border-amber-200';
        if (rank === 2) return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
        if (rank === 3) return 'bg-orange-50 text-orange-700 border-orange-200';
        return 'bg-white text-[#64748B] border-[#E2E8F0]';
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20 gap-3 text-[#64748B] font-semibold">
                <Loader2 className="animate-spin w-5 h-5" /> جاري تحميل لوحة الصدارة...
            </div>
        );
    }

    if (error) {
        return (
            <div className="py-16 text-center">
                <p className="text-[#64748B] font-semibold mb-4">{error}</p>
                <button
                    onClick={fetchLeaderboard}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F1F5F9] text-[#0F172A] font-bold hover:bg-[#E2E8F0] transition-colors"
                >
                    <RotateCcw size={16} /> إعادة المحاولة
                </button>
            </div>
        );
    }

    if (rows.length === 0) {
        return (
            <div className="py-20 text-center">
                <div className="w-16 h-16 rounded-full bg-[#F1F5F9] flex items-center justify-center mx-auto mb-4">
                    <Trophy className="text-[#94A3B8]" size={28} />
                </div>
                <p className="text-[#0F172A] font-bold mb-1">مفيش نقط لسه في الكورس ده</p>
                <p className="text-sm text-[#64748B]">
                    النقط بتتحسب لما الطلبة يحلوا امتحانات، يتفرجوا على الفيديوهات، ويسلّموا الواجبات.
                </p>
            </div>
        );
    }

    return (
        <div dir="rtl">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-100 flex items-center justify-center text-amber-600">
                        <Medal size={22} />
                    </div>
                    <div>
                        <h3 className="text-lg font-extrabold text-[#0F172A]">لوحة الصدارة</h3>
                        <p className="text-sm text-[#64748B]">{total} طالب لهم نقط في الكورس ده</p>
                    </div>
                </div>

                <button
                    onClick={fetchLeaderboard}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F1F5F9] text-[#0F172A] font-bold text-sm hover:bg-[#E2E8F0] transition-colors"
                >
                    <RotateCcw size={15} /> تحديث
                </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                <table className="w-full text-right">
                    <thead className="bg-[#F8FAFC] text-[#64748B] text-sm">
                        <tr>
                            <th className="py-4 px-5 font-bold">#</th>
                            <th className="py-4 px-5 font-bold">الطالب</th>
                            <th className="py-4 px-5 font-bold">الإجمالي</th>
                            <th className="py-4 px-5 font-bold">
                                <span className="inline-flex items-center gap-1"><HelpCircle size={14} /> امتحانات</span>
                            </th>
                            <th className="py-4 px-5 font-bold">
                                <span className="inline-flex items-center gap-1"><Video size={14} /> فيديوهات</span>
                            </th>
                            <th className="py-4 px-5 font-bold">
                                <span className="inline-flex items-center gap-1"><FileText size={14} /> واجبات</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.student_id} className="border-t border-[#F1F5F9] hover:bg-[#F8FAFC] transition-colors">
                                <td className="py-4 px-5">
                                    <span className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border font-extrabold text-sm ${rankStyle(r.rank)}`}>
                                        {r.rank}
                                    </span>
                                </td>
                                <td className="py-4 px-5">
                                    <p className="font-bold text-[#0F172A]">{r.name || '—'}</p>
                                    {r.phone && <p className="text-xs text-[#94A3B8] mt-0.5" dir="ltr">{r.phone}</p>}
                                </td>
                                <td className="py-4 px-5">
                                    <span className="font-extrabold text-[#0F172A] text-lg">{r.total_points}</span>
                                    <span className="text-xs text-[#94A3B8] mr-1">ن</span>
                                </td>
                                <td className="py-4 px-5 text-[#64748B] font-semibold">{r.exam_points}</td>
                                <td className="py-4 px-5 text-[#64748B] font-semibold">{r.video_points}</td>
                                <td className="py-4 px-5 text-[#64748B] font-semibold">{r.assignment_points}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {lastPage > 1 && (
                <div className="flex items-center justify-center gap-3 mt-6">
                    <button
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="p-2 rounded-xl bg-[#F1F5F9] text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#E2E8F0] transition-colors"
                    >
                        <ChevronRight size={18} />
                    </button>
                    <span className="text-sm font-bold text-[#64748B]">
                        صفحة {page} من {lastPage}
                    </span>
                    <button
                        onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                        disabled={page === lastPage}
                        className="p-2 rounded-xl bg-[#F1F5F9] text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#E2E8F0] transition-colors"
                    >
                        <ChevronLeft size={18} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default CourseLeaderboardPanel;
