import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import {
    ChevronLeft, Loader2, PlayCircle, Plus, Layout, Video, FileText,
    CheckCircle, HelpCircle, Award, Clock, Trash2, Edit2,
    List as ListIcon, Layers, Settings, Users, ArrowLeft,
    ChevronRight, CloudLightning, X, Phone, UserPlus, ChevronUp, ChevronDown, Copy, MessageCircle, Trophy, Search, RotateCcw, GripVertical, Medal
} from 'lucide-react';
import CourseChatPanel from '../components/CourseChatPanel';
import CourseCompetitionPanel from '../components/CourseCompetitionPanel';
import CourseLeaderboardPanel from '../components/CourseLeaderboardPanel';
import VideoLessonInsightsModal from '../components/VideoLessonInsightsModal';
import {
    DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
    SortableContext, verticalListSortingStrategy, useSortable, arrayMove, sortableKeyboardCoordinates
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const SortableRow = ({ id, children, className }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 10 : 'auto',
        position: 'relative',
    };
    return (
        <div ref={setNodeRef} style={style} className={className}>
            {children({ attributes, listeners })}
        </div>
    );
};

const DragHandle = ({ attributes, listeners }) => (
    <span
        {...attributes}
        {...listeners}
        title="اسحب لإعادة الترتيب"
        className="cursor-grab active:cursor-grabbing text-[#94A3B8] hover:text-[#0F172A] transition-colors touch-none inline-flex"
    >
        <GripVertical size={16} />
    </span>
);

const CourseCurriculum = () => {
    const { courseId } = useParams();
    const navigate = useNavigate();
    const [course, setCourse] = useState(null);
    const [lessons, setLessons] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('lessons');
    const [students, setStudents] = useState([]);
    const [studentsLoading, setStudentsLoading] = useState(false);
    const [parentModalOpen, setParentModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    const rawUser = JSON.parse(localStorage.getItem('user') || '{}');
    const user = rawUser.user || rawUser;
    const isAssistant = user.role === 'assistant';
    const [parentData, setParentData] = useState({ 
        student_id: null, 
        student_name: '', 
        parent_phone: '',
        parent_name: '',
        parent_email: '',
        parent_password: ''
    });
    const [units, setUnits] = useState([]);
    const [unitsLoading, setUnitsLoading] = useState(false);
    const [unitModalOpen, setUnitModalOpen] = useState(false);
    const [currentUnit, setCurrentUnit] = useState({ title: '', sort_order: 1 });
    const [unitSaving, setUnitSaving] = useState(false);
    const [quizSubmissions, setQuizSubmissions] = useState([]);
    const [loadingSubmissions, setLoadingSubmissions] = useState(false);
    const [submissionsModalOpen, setSubmissionsModalOpen] = useState(false);
    const [selectedQuiz, setSelectedQuiz] = useState(null);
    const [selectedStudentResult, setSelectedStudentResult] = useState(null);
    const [loadingResult, setLoadingResult] = useState(false);
    const [resultModalOpen, setResultModalOpen] = useState(false);
    const [submissionsMode, setSubmissionsMode] = useState('exam');
    const [assignmentStudentModalOpen, setAssignmentStudentModalOpen] = useState(false);
    const [selectedAssignmentStudent, setSelectedAssignmentStudent] = useState(null);
    const [sortConfig, setSortConfig] = useState({ key: 'points', direction: 'desc' });

    // ── Copy Unit state ──────────────────────────────────────────────────────
    const [copyUnitModalOpen, setCopyUnitModalOpen] = useState(false);
    const [copyUnitSource, setCopyUnitSource] = useState(null); // { id, title }
    const [myCourses, setMyCourses] = useState([]);
    const [copyUnitSaving, setCopyUnitSaving] = useState(false);

    // ── Copy Lesson state ────────────────────────────────────────────────────
    const [copyLessonModalOpen, setCopyLessonModalOpen] = useState(false);
    const [copyLessonSource, setCopyLessonSource] = useState(null); // { id, title }
    const [copyLessonStep, setCopyLessonStep] = useState('course'); // 'course' | 'unit'
    const [copyLessonSelectedCourse, setCopyLessonSelectedCourse] = useState(null);
    const [copyLessonUnits, setCopyLessonUnits] = useState([]);
    const [copyLessonUnitsLoading, setCopyLessonUnitsLoading] = useState(false);
    const [copyLessonSaving, setCopyLessonSaving] = useState(false);

    const [reorderingUnits, setReorderingUnits] = useState(false);
    const [reorderingLessonsUnitId, setReorderingLessonsUnitId] = useState(null);
    const dndSensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const [addStudentsOpen, setAddStudentsOpen] = useState(false);
    const [eligibleStudents, setEligibleStudents] = useState([]);
    const [selectedStudentIds, setSelectedStudentIds] = useState([]);
    const [loadingEligible, setLoadingEligible] = useState(false);
    const [bulkEnrolling, setBulkEnrolling] = useState(false);
    const [addStudentSearch, setAddStudentSearch] = useState('');
    const [videoInsightsLesson, setVideoInsightsLesson] = useState(null);
    const [resettingPoints, setResettingPoints] = useState(false);

    // Students pagination + server-side search
    const [studentSearch, setStudentSearch] = useState('');
    const [studentSearchInput, setStudentSearchInput] = useState('');
    const [studentsPage, setStudentsPage] = useState(1);
    const [studentsTotalPages, setStudentsTotalPages] = useState(1);
    const [studentsTotal, setStudentsTotal] = useState(0);
    const STUDENTS_PAGE_SIZE = 30;

    useEffect(() => {
        fetchCurriculum();
    }, [courseId]);

    // Reload students when page or search changes
    useEffect(() => {
        if (activeTab === 'students') {
            fetchStudents(studentsPage, studentSearch);
        }
    }, [activeTab, courseId, studentsPage, studentSearch]);

    const fetchCurriculum = async () => {
        try {
            const [cRes, lRes, uRes] = await Promise.all([
                api.get(`/teacher/courses/${courseId}`),
                api.get(`/teacher/courses/${courseId}/lessons`),
                api.get(`/teacher/courses/${courseId}/units`)
            ]);
            setCourse(cRes.data.data);
            setLessons(lRes.data.data);
            setUnits(uRes.data.data || []);
        } catch (err) {
            console.error(err);
            if (err.response?.status === 404) navigate('/teacher/courses');
        } finally {
            setLoading(false);
        }
    };

    const fetchStudents = async (page = 1, search = '') => {
        setStudentsLoading(true);
        try {
            const params = new URLSearchParams({ page, pageSize: STUDENTS_PAGE_SIZE });
            if (search) params.append('search', search);
            const res = await api.get(`/teacher/courses/${courseId}/students?${params}`);
            const body = res.data;
            // Support both paginated response {data, total, total_pages} and legacy {data: [...]}
            setStudents(body.data || []);
            setStudentsTotal(body.total ?? (body.data?.length ?? 0));
            setStudentsTotalPages(body.total_pages ?? 1);
        } catch (err) {
            console.error(err);
        } finally {
            setStudentsLoading(false);
        }
    };

    const fetchUnits = async () => {
        setUnitsLoading(true);
        try {
            const res = await api.get(`/teacher/courses/${courseId}/units`);
            setUnits(res.data.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setUnitsLoading(false);
        }
    };

    const handleSaveUnit = async (e) => {
        e.preventDefault();
        setUnitSaving(true);
        try {
            const payload = { ...currentUnit, course_id: parseInt(courseId) };
            if (currentUnit.id) {
                await api.put(`/teacher/units/${currentUnit.id}`, payload);
            } else {
                await api.post('/teacher/units', payload);
            }
            setUnitModalOpen(false);
            setCurrentUnit({ title: '', sort_order: 1 });
            fetchUnits();
        } catch (err) {
            alert('Failed to save unit.');
        } finally {
            setUnitSaving(false);
        }
    };

    const handleDeleteUnit = async (id) => {
        if (!window.confirm('Delete this unit? It may affect lessons.')) return;
        try {
            await api.delete(`/teacher/units/${id}`);
            fetchUnits();
        } catch (err) {
            alert('Error deleting unit');
        }
    };

    const handleUnitDragEnd = async (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const sorted = [...units].sort((a, b) => a.sort_order - b.sort_order);
        const oldIndex = sorted.findIndex((u) => String(u.id) === String(active.id));
        const newIndex = sorted.findIndex((u) => String(u.id) === String(over.id));
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(sorted, oldIndex, newIndex).map((u, idx) => ({ ...u, sort_order: idx + 1 }));
        setUnits(reordered);
        setReorderingUnits(true);
        try {
            await api.post('/teacher/units/reorder', {
                course_id: parseInt(courseId),
                ordered_ids: reordered.map((u) => u.id),
            });
        } catch (err) {
            alert('فشل حفظ ترتيب الوحدات');
            fetchUnits();
        } finally {
            setReorderingUnits(false);
        }
    };

    // NOTE: outer function must NOT be async — if it is, React receives a Promise
    // as onDragEnd (not a handler), dnd never saves, and the row snaps back.
    // Units work because handleUnitDragEnd is a direct function reference.
    const handleLessonDragEnd = (unitId, unitLessons) => async (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = unitLessons.findIndex((l) => String(l.id) === String(active.id));
        const newIndex = unitLessons.findIndex((l) => String(l.id) === String(over.id));
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(unitLessons, oldIndex, newIndex).map((l, idx) => ({ ...l, sort_order: idx + 1 }));
        setLessons((prev) => {
            const others = prev.filter((l) => String(l.unit_id) !== String(unitId));
            return [...others, ...reordered];
        });
        setReorderingLessonsUnitId(unitId);
        try {
            await api.post('/teacher/lessons/reorder', {
                unit_id: unitId,
                ordered_ids: reordered.map((l) => l.id),
            });
        } catch (err) {
            alert('فشل حفظ ترتيب الدروس');
            fetchCurriculum();
        } finally {
            setReorderingLessonsUnitId(null);
        }
    };

    const handleResetCoursePoints = async () => {
        const confirmed = window.confirm(
            'سيتم حذف كل نقاط الطلبة لهذا الكورس فقط من قاعدة البيانات (الليدربورد). هل تريد المتابعة؟'
        );
        if (!confirmed) return;
        setResettingPoints(true);
        try {
            const res = await api.post(`/teacher/courses/${courseId}/points/reset`);
            const deleted = res.data?.deleted_count ?? 0;
            alert(`تم تصفير النقاط بنجاح. عدد السجلات المحذوفة: ${deleted}`);
        } catch (err) {
            console.error(err);
            alert(err.response?.data?.message || 'فشل تصفير النقاط');
        } finally {
            setResettingPoints(false);
        }
    };

    const handleAssignParent = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.post('/teacher/assign-parent', {
                student_id: parentData.student_id,
                parent_phone: parentData.parent_phone,
                parent_name: parentData.parent_name,
                parent_email: parentData.parent_email,
                parent_password: parentData.parent_password
            });
            setParentModalOpen(false);
            setParentData({ student_id: null, student_name: '', parent_phone: '', parent_name: '', parent_email: '', parent_password: '' });
            alert('Parent assigned and linked successfully.');
            fetchStudents();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to assign parent.');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteLesson = async (id) => {
        if (!window.confirm('Delete this lesson?')) return;
        try {
            await api.delete(`/teacher/lessons/${id}`);
            fetchCurriculum();
        } catch (err) { alert('Error deleting lesson'); }
    };

    const handleViewSubmissions = async (lesson) => {
        if (lesson.type === 'video') {
            setVideoInsightsLesson(lesson);
            return;
        }
        setSelectedQuiz(lesson);
        setSubmissionsModalOpen(true);
        setLoadingSubmissions(true);
        setSubmissionsMode(lesson.type === 'assignment' ? 'assignment' : 'exam');
        try {
            const endpoint = lesson.type === 'assignment'
                ? `/teacher/lessons/${lesson.id}/assignment/submissions`
                : `/teacher/quizzes/${lesson.id}/submissions`;
            const res = await api.get(endpoint);
            setQuizSubmissions(res.data.data || []);
        } catch (err) {
            console.error('Error fetching submissions:', err);
        } finally {
            setLoadingSubmissions(false);
        }
    };

    const groupedAssignmentStudents = submissionsMode === 'assignment'
        ? Object.values(
            quizSubmissions.reduce((acc, sub) => {
                const key = sub.student_id;
                if (!acc[key]) {
                    acc[key] = {
                        student_id: sub.student_id,
                        student_name: sub.student_name,
                        submissions: [],
                    };
                }
                acc[key].submissions.push(sub);
                return acc;
            }, {})
          )
        : [];

    const handleViewAssignmentStudent = (studentGroup) => {
        setSelectedAssignmentStudent(studentGroup);
        setAssignmentStudentModalOpen(true);
    };

    const openAddStudentsModal = async () => {
        setAddStudentsOpen(true);
        setLoadingEligible(true);
        setSelectedStudentIds([]);
        setAddStudentSearch('');
        try {
            const res = await api.get('/teacher/courses/0/students');
            const all = res.data.data || [];
            const enrolledIds = new Set(students.map((s) => s.student_id));
            setEligibleStudents(all.filter((s) => !enrolledIds.has(s.student_id)));
        } catch (err) {
            console.error(err);
            alert('Failed to load students');
        } finally {
            setLoadingEligible(false);
        }
    };

    const toggleStudentSelection = (id) => {
        setSelectedStudentIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleBulkEnroll = async () => {
        if (selectedStudentIds.length === 0) return;
        setBulkEnrolling(true);
        try {
            const res = await api.post(`/teacher/courses/${courseId}/students/bulk`, {
                student_ids: selectedStudentIds,
            });
            setAddStudentsOpen(false);
            await fetchStudents();
            alert(res.data.message || 'Students enrolled');
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to enroll students');
        } finally {
            setBulkEnrolling(false);
        }
    };

    const handleViewStudentResult = async (studentId, submissionId) => {
        setLoadingResult(true);
        setResultModalOpen(true);
        try {
            const url = submissionId
                ? `/student/exam/${selectedQuiz.id}/result?studentId=${studentId}&submissionId=${submissionId}`
                : `/student/exam/${selectedQuiz.id}/result?studentId=${studentId}`;
            const res = await api.get(url);
            setSelectedStudentResult(res.data.data);
        } catch (err) {
            console.error('Error fetching result:', err);
            alert('Failed to load quiz results.');
            setResultModalOpen(false);
        } finally {
            setLoadingResult(false);
        }
    };

    // ── Fetch teacher's courses for copy modals ──────────────────────────────
    const fetchMyCourses = async () => {
        if (myCourses.length > 0) return; // cache
        try {
            const res = await api.get('/teacher/courses');
            setMyCourses(res.data.data || []);
        } catch (err) { console.error(err); }
    };

    // ── Open copy-unit modal ──────────────────────────────────────────────────
    const openCopyUnit = async (unit) => {
        setCopyUnitSource(unit);
        await fetchMyCourses();
        setCopyUnitModalOpen(true);
    };

    const handleCopyUnit = async (destCourseId) => {
        setCopyUnitSaving(true);
        try {
            await api.post(`/teacher/units/${copyUnitSource.id}/copy`, { destination_course_id: destCourseId });
            setCopyUnitModalOpen(false);
            alert('تم نسخ الوحدة بنجاح!');
        } catch (err) {
            alert(err.response?.data?.message || 'فشل نسخ الوحدة');
        } finally {
            setCopyUnitSaving(false);
        }
    };

    // ── Open copy-lesson modal ────────────────────────────────────────────────
    const openCopyLesson = async (lesson) => {
        setCopyLessonSource(lesson);
        setCopyLessonStep('course');
        setCopyLessonSelectedCourse(null);
        setCopyLessonUnits([]);
        await fetchMyCourses();
        setCopyLessonModalOpen(true);
    };

    const handleCopyLessonSelectCourse = async (courseItem) => {
        setCopyLessonSelectedCourse(courseItem);
        setCopyLessonUnitsLoading(true);
        setCopyLessonStep('unit');
        try {
            const res = await api.get(`/teacher/courses/${courseItem.id}/units`);
            setCopyLessonUnits(res.data.data || []);
        } catch (err) {
            alert('فشل تحميل الوحدات');
            setCopyLessonStep('course');
        } finally {
            setCopyLessonUnitsLoading(false);
        }
    };

    const handleCopyLesson = async (destUnitId) => {
        setCopyLessonSaving(true);
        try {
            await api.post(`/teacher/lessons/${copyLessonSource.id}/copy`, { destination_unit_id: destUnitId });
            setCopyLessonModalOpen(false);
            alert('تم نسخ الدرس بنجاح!');
        } catch (err) {
            alert(err.response?.data?.message || 'فشل نسخ الدرس');
        } finally {
            setCopyLessonSaving(false);
        }
    };

    const handleSort = (key) => {
        let direction = 'desc';
        if (sortConfig.key === key && sortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setSortConfig({ key, direction });
    };

    const getSortedStudents = (list) => {
        const sorted = [...list].sort((a, b) => {
            let aVal, bVal;
            const cid = parseInt(courseId);

            switch (sortConfig.key) {
                case 'name':
                    aVal = a.student_name?.toLowerCase() || '';
                    bVal = b.student_name?.toLowerCase() || '';
                    break;
                case 'points':
                case 'score': // legacy key — rank by points
                    aVal = a.total_points || 0;
                    bVal = b.total_points || 0;
                    break;
                case 'progress':
                    aVal = a.enrolled_courses?.find(c => c.id === cid)?.progress || 0;
                    bVal = b.enrolled_courses?.find(c => c.id === cid)?.progress || 0;
                    break;
                case 'date_enrolled':
                    aVal = a.enrolled_courses?.find(c => c.id === cid)?.enrolled_at || '';
                    bVal = b.enrolled_courses?.find(c => c.id === cid)?.enrolled_at || '';
                    break;
                case 'expiry':
                    aVal = a.enrolled_courses?.find(c => c.id === cid)?.expiry_date || '';
                    bVal = b.enrolled_courses?.find(c => c.id === cid)?.expiry_date || '';
                    break;
                case 'status':
                    aVal = a.is_active ? 1 : 0;
                    bVal = b.is_active ? 1 : 0;
                    break;
                default:
                    return 0;
            }

            if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
        return sorted;
    };

    const sortedStudents = getSortedStudents(students);
    const filteredEligibleStudents = eligibleStudents.filter((s) => {
        const q = addStudentSearch.trim().toLowerCase();
        if (!q) return true;
        const name = (s.student_name || '').toLowerCase();
        const email = (s.student_email || '').toLowerCase();
        return name.includes(q) || email.includes(q);
    });
    const allFilteredEligibleSelected =
        filteredEligibleStudents.length > 0 &&
        filteredEligibleStudents.every((s) => selectedStudentIds.includes(s.student_id));
    const filteredEligibleSelectedCount = filteredEligibleStudents.filter((s) =>
        selectedStudentIds.includes(s.student_id)
    ).length;
    const toggleAllFilteredEligible = (selectAll) => {
        const ids = filteredEligibleStudents.map((s) => s.student_id);
        setSelectedStudentIds((prev) => {
            if (selectAll) {
                return Array.from(new Set([...prev, ...ids]));
            }
            return prev.filter((id) => !ids.includes(id));
        });
    };

    const getTypeBadge = (type) => {
        switch (type) {
            case 'video':
                return <span className="flex items-center gap-1.5 text-[#0F172A] text-sm font-bold uppercase tracking-widest"><PlayCircle size={14} /> Video</span>;
            case 'exam':
                return <span className="flex items-center gap-1.5 text-[#0F172A] text-sm font-bold uppercase tracking-widest"><HelpCircle size={14} /> Exam</span>;
            case 'assignment':
                return <span className="flex items-center gap-1.5 text-[#0F172A] text-sm font-bold uppercase tracking-widest"><FileText size={14} /> Assignment</span>;
            case 'text':
                return <span className="flex items-center gap-1.5 text-[#0F172A] text-sm font-bold uppercase tracking-widest"><FileText size={14} /> Text</span>;
            default:
                return <span className="flex items-center gap-1.5 text-[#0F172A] text-sm font-bold uppercase tracking-widest"><PlayCircle size={14} /> Lesson</span>;
        }
    };

    if (loading) return (
        <div className="flex h-[80vh] items-center justify-center">
            <Loader2 className="animate-spin text-black w-8 h-8" />
        </div>
    );

    return (
        <div className="space-y-10 pb-10">
            {/* Breadcrumbs */}
            <div className="flex items-center text-sm font-bold text-[#64748B] mb-8 tracking-widest uppercase">
                <Link to="/teacher" className="hover:text-black transition-colors">Dashboard</Link>
                <ChevronRight size={14} className="mx-3" />
                <Link to="/teacher/courses" className="hover:text-black transition-colors">Courses</Link>
                <ChevronRight size={14} className="mx-3" />
                <span className="text-black">{course?.title}</span>
            </div>

            {/* Header section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-6 border-b border-[#E2E8F0]">
                <div>
                    <h1 className="text-[32px] font-extrabold text-[#0F172A] tracking-tight">{course?.title}</h1>
                    <p className="text-[#64748B] text-base font-semibold mt-2">
                        {activeTab === 'lessons'
                            ? 'Curriculum Builder & Lesson Management'
                            : activeTab === 'leaderboard'
                                ? 'ترتيب الطلبة بالنقط في الكورس'
                                : 'Course Participants & Performance'}
                    </p>
                </div>

                {activeTab === 'lessons' ? (
                    <div className="flex gap-3 flex-wrap">
                        {!isAssistant && (
                            <button
                                onClick={handleResetCoursePoints}
                                disabled={resettingPoints}
                                className="bg-red-50 text-red-700 hover:bg-red-100 px-6 py-3 font-bold tracking-tight flex items-center justify-center gap-2 transition-all border border-red-100 rounded-lg disabled:opacity-60"
                            >
                                {resettingPoints ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}
                                Reset Points
                            </button>
                        )}
                        <button
                            onClick={() => {
                                setCurrentUnit({ title: '', sort_order: units.length + 1 });
                                setUnitModalOpen(true);
                            }}
                            className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-6 py-3 font-bold tracking-tight flex items-center justify-center gap-2 transition-all border border-indigo-100 rounded-lg"
                        >
                            <Layers size={18} /> Manage Units
                        </button>
                        {!isAssistant && (
                            <Link
                                to={`/teacher/courses/${courseId}/lessons/new`}
                                className="bg-[#0F172A] hover:bg-black text-white px-6 py-3 font-bold tracking-tight flex items-center justify-center gap-2 transition-all"
                            >
                                <Plus size={18} /> Add New Lesson
                            </Link>
                        )}
                    </div>
                ) : (
                    <Link
                        to="/teacher/students"
                        className="bg-[#0F172A] hover:bg-black text-white px-6 py-3 font-bold tracking-tight flex items-center justify-center gap-2 transition-all"
                    >
                        <Users size={18} /> Manage All Students
                    </Link>
                )}
            </div>

            {/* Tabs - Flat Style */}
            <div className="flex items-center gap-8 border-b-2 border-transparent">
                <button
                    onClick={() => setActiveTab('lessons')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'lessons' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    Lessons ({lessons.length})
                </button>
                <button
                    onClick={() => setActiveTab('students')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'students' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    Students ({students.length})
                </button>
                <button
                    onClick={() => setActiveTab('chat')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'chat' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    <MessageCircle size={16} /> Chat
                </button>
                <button
                    onClick={() => setActiveTab('units')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'units' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    Units ({units.length})
                </button>
                <button
                    onClick={() => setActiveTab('competitions')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'competitions' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    <Trophy size={16} /> مسابقات
                </button>
                <button
                    onClick={() => setActiveTab('leaderboard')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'leaderboard' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    <Medal size={16} /> لوحة الصدارة
                </button>
                <button
                    onClick={() => setActiveTab('settings')}
                    className={`flex items-center gap-2 pb-2 transition-all duration-200 ${activeTab === 'settings' ? 'text-[#0F172A] font-extrabold border-b-2 border-[#0F172A]' : 'text-[#94A3B8] font-bold hover:text-[#0F172A]'}`}
                >
                    Settings
                </button>
            </div>

            {/* Content Area */}
            <div className="-mx-2">
                {activeTab === 'lessons' ? (
                    lessons.length === 0 ? (
                        <div className="py-20 text-center">
                            <p className="font-extrabold text-[#0F172A] text-xl">No lessons yet</p>
                            <p className="text-sm font-semibold text-[#64748B] mt-2 mb-6">Create material to populate this module.</p>
                            <Link
                                to={`/teacher/courses/${courseId}/lessons/new`}
                                className="text-[#0F172A] font-bold border-b border-[#0F172A] pb-0.5 hover:text-black hover:border-black transition-all inline-flex items-center gap-2"
                            >
                                <Plus size={16} /> Create Lesson
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <p className="text-xs font-semibold text-[#94A3B8] px-2 flex items-center gap-1.5">
                                <GripVertical size={13} /> اسحب أيقونة النقاط لإعادة ترتيب الدروس داخل كل وحدة.
                            </p>
                            {[...units].sort((a, b) => a.sort_order - b.sort_order).map((unit) => {
                                const unitLessons = lessons.filter((l) => l.unit_id === unit.id).sort((a, b) => a.sort_order - b.sort_order);
                                if (unitLessons.length === 0) return null;
                                return (
                                    <div key={unit.id} className="border border-[#E2E8F0] rounded-2xl overflow-hidden">
                                        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                                            <div className="flex items-center gap-2">
                                                <Layers size={15} className="text-indigo-600" />
                                                <p className="font-extrabold text-[#0F172A] text-sm">{unit.title}</p>
                                                <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-widest">
                                                    {unitLessons.length} Lesson{unitLessons.length !== 1 ? 's' : ''}
                                                </span>
                                            </div>
                                            {reorderingLessonsUnitId === unit.id && <Loader2 size={14} className="animate-spin text-indigo-500" />}
                                        </div>
                                        <DndContext
                                            sensors={dndSensors}
                                            collisionDetection={closestCenter}
                                            onDragEnd={handleLessonDragEnd(unit.id, unitLessons)}
                                        >
                                            <SortableContext items={unitLessons.map((l) => l.id)} strategy={verticalListSortingStrategy}>
                                                <div className="divide-y divide-[#F1F5F9]">
                                                    {unitLessons.map((lesson, idx) => {
                                                        const num = (idx + 1).toString().padStart(2, '0');
                                                        return (
                                                            <SortableRow
                                                                key={lesson.id}
                                                                id={lesson.id}
                                                                className="grid grid-cols-1 md:grid-cols-12 gap-4 py-5 px-4 hover:bg-[#F8FAFC] transition-colors items-center group"
                                                            >
                                                                {(dragHandle) => (
                                                                    <>
                                                                        <div className="col-span-1 font-bold text-[#64748B] hidden md:flex items-center gap-2">
                                                                            <DragHandle {...dragHandle} />
                                                                            {num}
                                                                        </div>
                                                                        <div className="col-span-5">
                                                                            <p
                                                                                className={`font-extrabold text-[#0F172A] text-base group-hover:underline decoration-2 underline-offset-2 ${(lesson.type === 'exam' || lesson.type === 'assignment' || lesson.type === 'video') ? 'cursor-pointer text-indigo-700' : ''}`}
                                                                                onClick={() => (lesson.type === 'exam' || lesson.type === 'assignment' || lesson.type === 'video') && handleViewSubmissions(lesson)}
                                                                            >
                                                                                {lesson.title}
                                                                            </p>
                                                                        </div>
                                                                        <div className="col-span-2">
                                                                            {getTypeBadge(lesson.type)}
                                                                        </div>
                                                                        <div className="col-span-3 flex items-center gap-2 text-sm text-[#0F172A] font-semibold">
                                                                            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div> Published
                                                                        </div>
                                                                        <div className="col-span-1 text-right flex justify-end gap-2">
                                                                            <button
                                                                                onClick={() => openCopyLesson(lesson)}
                                                                                title="نسخ الدرس إلى كورس آخر"
                                                                                className="text-[#94A3B8] hover:text-indigo-600 transition-all"
                                                                            >
                                                                                <Copy size={16} />
                                                                            </button>
                                                                            <Link
                                                                                to={`/teacher/courses/${courseId}/lessons/${lesson.id}/edit`}
                                                                                className="text-[#94A3B8] hover:text-[#0F172A] transition-all"
                                                                            >
                                                                                <Edit2 size={18} />
                                                                            </Link>
                                                                            {!isAssistant && (
                                                                                <button
                                                                                    onClick={() => handleDeleteLesson(lesson.id)}
                                                                                    className="text-[#94A3B8] hover:text-red-600 transition-all"
                                                                                >
                                                                                    <Trash2 size={18} />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </SortableRow>
                                                        );
                                                    })}
                                                </div>
                                            </SortableContext>
                                        </DndContext>
                                    </div>
                                );
                            })}

                            {(() => {
                                const unitIds = new Set(units.map((u) => u.id));
                                const noUnitLessons = lessons.filter((l) => !unitIds.has(l.unit_id)).sort((a, b) => a.sort_order - b.sort_order);
                                if (noUnitLessons.length === 0) return null;
                                return (
                                    <div className="border border-amber-200 rounded-2xl overflow-hidden">
                                        <div className="px-4 py-3 bg-amber-50 border-b border-amber-200">
                                            <p className="font-extrabold text-amber-800 text-sm">دروس بدون وحدة</p>
                                            <p className="text-[11px] text-amber-700 font-semibold mt-0.5">اربط هذه الدروس بوحدة من زر التعديل حتى تقدر تعيد ترتيبها.</p>
                                        </div>
                                        <div className="divide-y divide-[#F1F5F9]">
                                            {noUnitLessons.map((lesson, idx) => {
                                                const num = (idx + 1).toString().padStart(2, '0');
                                                return (
                                                    <div key={lesson.id} className="grid grid-cols-1 md:grid-cols-12 gap-4 py-5 px-4 hover:bg-[#F8FAFC] transition-colors items-center group">
                                                        <div className="col-span-1 font-bold text-[#64748B] hidden md:block">{num}</div>
                                                        <div className="col-span-5">
                                                            <p
                                                                className={`font-extrabold text-[#0F172A] text-base group-hover:underline decoration-2 underline-offset-2 ${(lesson.type === 'exam' || lesson.type === 'assignment' || lesson.type === 'video') ? 'cursor-pointer text-indigo-700' : ''}`}
                                                                onClick={() => (lesson.type === 'exam' || lesson.type === 'assignment' || lesson.type === 'video') && handleViewSubmissions(lesson)}
                                                            >
                                                                {lesson.title}
                                                            </p>
                                                        </div>
                                                        <div className="col-span-2">
                                                            {getTypeBadge(lesson.type)}
                                                        </div>
                                                        <div className="col-span-3 flex items-center gap-2 text-sm text-[#0F172A] font-semibold">
                                                            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div> Published
                                                        </div>
                                                        <div className="col-span-1 text-right flex justify-end gap-2">
                                                            <button
                                                                onClick={() => openCopyLesson(lesson)}
                                                                title="نسخ الدرس إلى كورس آخر"
                                                                className="text-[#94A3B8] hover:text-indigo-600 transition-all"
                                                            >
                                                                <Copy size={16} />
                                                            </button>
                                                            <Link
                                                                to={`/teacher/courses/${courseId}/lessons/${lesson.id}/edit`}
                                                                className="text-[#94A3B8] hover:text-[#0F172A] transition-all"
                                                            >
                                                                <Edit2 size={18} />
                                                            </Link>
                                                            {!isAssistant && (
                                                                <button
                                                                    onClick={() => handleDeleteLesson(lesson.id)}
                                                                    className="text-[#94A3B8] hover:text-red-600 transition-all"
                                                                >
                                                                    <Trash2 size={18} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    )
                ) : activeTab === 'chat' ? (
                    <CourseChatPanel courseId={parseInt(courseId, 10)} />
                ) : activeTab === 'competitions' ? (
                    <CourseCompetitionPanel courseId={parseInt(courseId, 10)} students={students} />
                ) : activeTab === 'leaderboard' ? (
                    <CourseLeaderboardPanel courseId={parseInt(courseId, 10)} />
                ) : activeTab === 'students' ? (
                    studentsLoading ? (
                        <div className="flex items-center justify-center py-20 gap-3 text-[#64748B] font-semibold">
                            <Loader2 className="animate-spin w-5 h-5" /> Loading participants...
                        </div>
                    ) : students.length === 0 ? (
                        <div className="py-20 text-center">
                            <p className="font-extrabold text-[#0F172A] text-xl">No students registered</p>
                            <p className="text-sm font-semibold text-[#64748B] mt-2 mb-6">Add students directly to this course.</p>
                            <button
                                onClick={openAddStudentsModal}
                                className="bg-[#0F172A] hover:bg-black text-white px-6 py-3 rounded-xl font-bold inline-flex items-center gap-2"
                            >
                                <UserPlus size={16} /> Add Students
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-col border-t border-b border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                            {/* Sort Bar */}
                            <div className="bg-[#F8FAFC] px-4 py-3 flex items-center justify-between border-b border-[#E2E8F0]">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-black text-[#94A3B8] uppercase tracking-widest">Sort By:</span>
                                    {[
                                        { key: 'name', label: 'Alphabetical' },
                                        { key: 'points', label: 'Points' },
                                        { key: 'date_enrolled', label: 'Date Enrolled' },
                                        { key: 'expiry', label: 'Ending Enrollment' }
                                    ].map(opt => (
                                        <button
                                            key={opt.key}
                                            onClick={() => handleSort(opt.key)}
                                            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all flex items-center gap-1.5 border ${
                                                sortConfig.key === opt.key 
                                                ? 'bg-[#0F172A] border-[#0F172A] text-white' 
                                                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]'
                                            }`}
                                        >
                                            {opt.label}
                                            {sortConfig.key === opt.key && (
                                                sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                            )}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex items-center gap-3">
                                    {/* Server-side search */}
                                    <div className="relative">
                                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" size={13} />
                                        <input
                                            type="text"
                                            placeholder="ابحث عن طالب..."
                                            value={studentSearchInput}
                                            onChange={e => setStudentSearchInput(e.target.value)}
                                            onKeyDown={e => { if (e.key === 'Enter') { setStudentSearch(studentSearchInput.trim()); setStudentsPage(1); } }}
                                            className="pr-8 pl-3 py-1.5 border border-[#E2E8F0] rounded-lg text-xs font-medium text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-indigo-400 w-40"
                                        />
                                    </div>
                                    <button
                                        onClick={() => { setStudentSearch(studentSearchInput.trim()); setStudentsPage(1); }}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                                    >
                                        بحث
                                    </button>
                                    {studentSearch && (
                                        <button onClick={() => { setStudentSearch(''); setStudentSearchInput(''); setStudentsPage(1); }} className="text-xs text-[#94A3B8] hover:text-red-500 font-bold">✕ إلغاء</button>
                                    )}
                                    <button
                                        onClick={openAddStudentsModal}
                                        className="bg-[#0F172A] hover:bg-black text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2"
                                    >
                                        <UserPlus size={14} /> Add Students
                                    </button>
                                    <p className="text-[10px] font-bold text-[#64748B]">
                                        {studentsTotal > 0 ? `${studentsTotal} طالب إجمالي` : `${students.length} طالب`}
                                    </p>
                                </div>
                            </div>

                            {/* Header Row */}
                            <div className="grid grid-cols-12 gap-4 py-4 px-2 text-xs font-bold text-[#94A3B8] uppercase tracking-widest hidden md:grid">
                                <div className="col-span-5">Student</div>
                                <div className="col-span-3">Progress</div>
                                <div className="col-span-2 text-center">Points</div>
                                <div className="col-span-2 text-right">Actions</div>
                            </div>

                            {sortedStudents.map((student) => {
                                // Find progress for this specific course
                                const courseInfo = student.enrolled_courses?.find(c => c.id === parseInt(courseId));
                                const progress = courseInfo?.progress || 0;

                                return (
                                    <div key={student.student_id} className="grid grid-cols-1 md:grid-cols-12 gap-4 py-5 px-2 hover:bg-[#F8FAFC] transition-colors items-center group">
                                        <div className="col-span-5 flex items-center gap-3">
                                            <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 rounded-full flex items-center justify-center text-indigo-700 font-bold overflow-hidden flex-shrink-0">
                                                {student.profile_image_url ? (
                                                    <img src={student.profile_image_url} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                    student.student_name?.charAt(0)
                                                )}
                                            </div>
                                            <div>
                                                <p className="font-extrabold text-[#0F172A] text-sm">{student.student_name}</p>
                                                <p className="text-[11px] text-[#94A3B8] font-bold tracking-tight">{student.student_email}</p>
                                            </div>
                                        </div>
                                        <div className="col-span-3 pr-8">
                                            <div className="flex items-center gap-3">
                                                <div className="flex-1 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-1000 ${progress >= 80 ? 'bg-green-500' : progress >= 50 ? 'bg-amber-400' : 'bg-red-400'}`}
                                                        style={{ width: `${progress}%` }}
                                                    ></div>
                                                </div>
                                                <span className="text-[11px] font-black text-[#64748B] w-8">{progress}%</span>
                                            </div>
                                        </div>
                                        <div className="col-span-2 text-center">
                                            <span className={`px-2 py-1.5 rounded-lg text-[11px] font-black tracking-widest uppercase ${
                                                (student.total_points || 0) > 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-[#F1F5F9] text-[#94A3B8]'
                                            }`}>
                                                {student.total_points ?? 0}
                                            </span>
                                        </div>
                                        <div className="col-span-2 flex items-center justify-end gap-3">
                                            <span className={`text-[10px] font-black uppercase tracking-widest ${student.is_active ? 'text-green-600' : 'text-[#94A3B8]'} mr-2`}>
                                                {student.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                            <button
                                                onClick={() => {
                                                    setParentData({
                                                        student_id: student.student_id,
                                                        student_name: student.student_name,
                                                        parent_phone: student.parent_phone || '',
                                                        parent_name: '',
                                                        parent_email: '',
                                                        parent_password: ''
                                                    });
                                                    setParentModalOpen(true);
                                                }}
                                                className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 flex items-center justify-center transition-all"
                                                title="Assign Parent"
                                            >
                                                <UserPlus size={14} />
                                            </button>
                                        </div>
                                    </div>
                                )
                            })}

                            {/* Pagination */}
                            {studentsTotalPages > 1 && (
                                <div className="flex items-center justify-center gap-2 py-4 border-t border-[#E2E8F0]">
                                    <button
                                        disabled={studentsPage <= 1}
                                        onClick={() => setStudentsPage(p => p - 1)}
                                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-[#E2E8F0] disabled:opacity-40 hover:bg-[#F1F5F9] transition-all"
                                    >
                                        ← السابق
                                    </button>
                                    <span className="text-[11px] font-bold text-[#64748B]">
                                        صفحة {studentsPage} من {studentsTotalPages}
                                    </span>
                                    <button
                                        disabled={studentsPage >= studentsTotalPages}
                                        onClick={() => setStudentsPage(p => p + 1)}
                                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-[#E2E8F0] disabled:opacity-40 hover:bg-[#F1F5F9] transition-all"
                                    >
                                        التالي →
                                    </button>
                                </div>
                            )}
                        </div>
                    )
                ) : activeTab === 'units' ? (
                    <div className="flex flex-col border-t border-b border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                        <div className="grid grid-cols-12 gap-4 py-4 px-2 text-xs font-bold text-[#94A3B8] uppercase tracking-widest hidden md:grid items-center">
                            <div className="col-span-1 flex items-center gap-2">
                                Order
                                {reorderingUnits && <Loader2 size={12} className="animate-spin text-indigo-500" />}
                            </div>
                            <div className="col-span-8">Unit Title</div>
                            <div className="col-span-3 text-right">Actions</div>
                        </div>

                        {units.length === 0 ? (
                            <div className="py-20 text-center col-span-12">
                                <p className="font-extrabold text-[#0F172A] text-xl">No units defined</p>
                                <p className="text-sm font-semibold text-[#64748B] mt-2">Units help organize lessons into logical sections.</p>
                            </div>
                        ) : (
                            <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={handleUnitDragEnd}>
                                <SortableContext items={[...units].sort((a, b) => a.sort_order - b.sort_order).map((u) => u.id)} strategy={verticalListSortingStrategy}>
                                    {[...units].sort((a, b) => a.sort_order - b.sort_order).map((unit) => (
                                        <SortableRow
                                            key={unit.id}
                                            id={unit.id}
                                            className="grid grid-cols-12 gap-4 py-6 px-2 hover:bg-[#F8FAFC] transition-colors items-center group"
                                        >
                                            {(dragHandle) => (
                                                <>
                                                    <div className="col-span-1 font-bold text-[#64748B] flex items-center gap-2">
                                                        <DragHandle {...dragHandle} />
                                                        {unit.sort_order}
                                                    </div>
                                                    <div className="col-span-8">
                                                        <p className="font-extrabold text-[#0F172A] text-base">{unit.title}</p>
                                                    </div>
                                                    <div className="col-span-3 text-right flex justify-end gap-2">
                                                        <button
                                                            onClick={() => openCopyUnit(unit)}
                                                            title="نسخ الوحدة إلى كورس آخر"
                                                            className="text-[#94A3B8] hover:text-indigo-600 transition-all"
                                                        >
                                                            <Copy size={16} />
                                                        </button>
                                                        <button onClick={() => { setCurrentUnit(unit); setUnitModalOpen(true); }} className="text-[#94A3B8] hover:text-[#0F172A] transition-all">
                                                            <Edit2 size={18} />
                                                        </button>
                                                        {!isAssistant && (
                                                            <button onClick={() => handleDeleteUnit(unit.id)} className="text-[#94A3B8] hover:text-red-600 transition-all">
                                                                <Trash2 size={18} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </>
                                            )}
                                        </SortableRow>
                                    ))}
                                </SortableContext>
                            </DndContext>
                        )}
                    </div>
                ) : (
                    <div className="py-12 max-w-xl mx-auto space-y-6">
                        <div className="text-center">
                            <Settings className="mx-auto text-[#94A3B8] mb-4" size={40} />
                            <p className="font-extrabold text-[#0F172A] text-xl">Module Settings</p>
                            <p className="text-sm font-semibold text-[#64748B] mt-2">إدارة إعدادات الكورس والنقاط.</p>
                        </div>
                        <div className="border border-red-100 bg-red-50/60 rounded-2xl p-6 text-right">
                            <h3 className="font-extrabold text-[#0F172A] text-lg mb-2">تصفير نقاط الكورس</h3>
                            <p className="text-sm font-semibold text-[#64748B] mb-4 leading-relaxed">
                                يحذف كل نقاط الطلبة لهذا الكورس فقط من قاعدة البيانات (يؤثر على ترتيب الليدربورد داخل الكورس).
                            </p>
                            <button
                                onClick={handleResetCoursePoints}
                                disabled={resettingPoints}
                                className="bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 font-bold rounded-lg flex items-center gap-2 disabled:opacity-60 mr-auto"
                            >
                                {resettingPoints ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
                                Reset Points
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Parent Modal */}
            {parentModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm flex items-center justify-center p-4 z-[150] animate-in fade-in duration-200">
                    <div className="bg-white rounded-[32px] w-full max-w-lg shadow-xl p-8 animate-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center mb-8 border-b border-[#F1F5F9] pb-6">
                            <div>
                                <h2 className="text-2xl font-bold text-[#0F172A]">Assign Parent</h2>
                                <p className="text-sm text-[#64748B] mt-1">Link an existing parent or create a new one for {parentData.student_name}.</p>
                            </div>
                            <button onClick={() => setParentModalOpen(false)} className="w-10 h-10 rounded-full bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] flex items-center justify-center transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAssignParent} className="space-y-4 text-left">
                            <div>
                                <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Parent Phone Number</label>
                                <div className="relative">
                                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]" size={18} />
                                    <input
                                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-12 pl-12 pr-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                        placeholder="0123456789"
                                        value={parentData.parent_phone}
                                        onChange={e => setParentData({ ...parentData, parent_phone: e.target.value })}
                                        required
                                    />
                                </div>
                                <p className="text-[10px] text-[#94A3B8] mt-1 font-bold">Existing parent accounts are linked instantly.</p>
                            </div>

                            <div className="pt-2 border-t border-[#F1F5F9] mt-4">
                                <p className="text-xs font-bold text-[#64748B] mb-4 uppercase tracking-widest">Create New Record (If Phone Not Exists)</p>
                                
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Parent Name</label>
                                        <input
                                            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-11 px-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                            placeholder="Full Name"
                                            value={parentData.parent_name}
                                            onChange={e => setParentData({ ...parentData, parent_name: e.target.value })}
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Email</label>
                                            <input
                                                type="email"
                                                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-11 px-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                                placeholder="parent@example.com"
                                                value={parentData.parent_email}
                                                onChange={e => setParentData({ ...parentData, parent_email: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Password</label>
                                            <input
                                                type="password"
                                                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-11 px-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                                placeholder="••••••••"
                                                value={parentData.parent_password}
                                                onChange={e => setParentData({ ...parentData, parent_password: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={saving}
                                className="w-full bg-[#0F172A] text-white h-14 rounded-2xl font-extrabold flex items-center justify-center gap-2 hover:bg-black transition-all shadow-lg shadow-slate-900/10 active:scale-[0.98] disabled:opacity-70 mt-6"
                            >
                                {saving ? <Loader2 className="animate-spin" size={20} /> : 'Process Assignment'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Unit Modal */}
            {unitModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm flex items-center justify-center p-4 z-[150] animate-in fade-in duration-200">
                    <div className="bg-white rounded-[32px] w-full max-w-md shadow-xl p-8 animate-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center mb-8 border-b border-[#F1F5F9] pb-6">
                            <div>
                                <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{currentUnit.id ? 'Edit Unit' : 'Create New Unit'}</h2>
                                <p className="text-sm text-[#64748B] mt-1 font-medium">Organize your curriculum structure.</p>
                            </div>
                            <button onClick={() => setUnitModalOpen(false)} className="w-10 h-10 rounded-full bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] flex items-center justify-center transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveUnit} className="space-y-6 text-left">
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Unit Title</label>
                                    <input
                                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-12 px-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                        placeholder="E.g., Getting Started with Fundamentals"
                                        value={currentUnit.title}
                                        onChange={e => setCurrentUnit({ ...currentUnit, title: e.target.value })}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-sm font-bold text-[#0F172A] mb-1.5 block">Sort Order</label>
                                    <input
                                        type="number"
                                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-12 px-4 rounded-xl text-sm font-semibold text-[#0F172A] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-mono"
                                        value={currentUnit.sort_order}
                                        onChange={e => setCurrentUnit({ ...currentUnit, sort_order: parseInt(e.target.value) || 1 })}
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={unitSaving}
                                className="w-full bg-[#0F172A] text-white h-14 rounded-2xl font-extrabold flex items-center justify-center gap-2 hover:bg-black transition-all shadow-lg shadow-slate-900/10 active:scale-[0.98] disabled:opacity-70 mt-6"
                            >
                                {unitSaving ? <Loader2 className="animate-spin" size={20} /> : (currentUnit.id ? 'Update Unit' : 'Create Unit')}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Bottom Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pt-10 border-t border-[#E2E8F0]">
                <div>
                    <p className="text-xs font-bold text-[#94A3B8] uppercase tracking-widest mb-1">Total Duration</p>
                    <p className="text-2xl font-black text-[#0F172A]">12h 45m</p>
                </div>
                <div>
                    <p className="text-xs font-bold text-[#94A3B8] uppercase tracking-widest mb-1">Assessments</p>
                    <p className="text-2xl font-black text-[#0F172A]">4 Quizzes</p>
                </div>
                <div>
                    <p className="text-xs font-bold text-[#94A3B8] uppercase tracking-widest mb-1">Status</p>
                    <p className="text-2xl font-black text-[#0F172A]">Live</p>
                </div>
            </div>

            {/* Quiz Submissions Modal */}
            {submissionsModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm z-[250] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-8 border-b border-[#F1F5F9] bg-[#F8FAFC]/50 flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
                                    {submissionsMode === 'assignment' ? 'Assignment Submissions' : 'Quiz Submissions'}
                                </h2>
                                <p className="text-[#64748B] text-sm font-medium mt-1">Reviewing results for <span className="text-indigo-600 font-bold">{selectedQuiz?.title}</span></p>
                            </div>
                            <button onClick={() => setSubmissionsModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-[#E2E8F0] shadow-sm text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-8 max-h-[60vh] overflow-y-auto custom-scrollbar">
                            {loadingSubmissions ? (
                                <div className="flex flex-col items-center justify-center py-20">
                                    <Loader2 className="animate-spin text-indigo-600 w-10 h-10 mb-4" />
                                    <p className="text-[#64748B] font-medium">Fetching submissions...</p>
                                </div>
                            ) : quizSubmissions.length === 0 ? (
                                <div className="text-center py-20">
                                    <CheckCircle className="mx-auto text-[#94A3B8] w-12 h-12 mb-4 opacity-20" />
                                    <p className="text-[#0F172A] font-bold text-lg">No submissions yet</p>
                                    <p className="text-[#64748B]">Students will appear here once they complete the quiz.</p>
                                </div>
                            ) : submissionsMode === 'assignment' ? (
                                <div className="space-y-4">
                                    {groupedAssignmentStudents.map(group => (
                                        <div
                                            key={group.student_id}
                                            onClick={() => handleViewAssignmentStudent(group)}
                                            className="flex items-center justify-between p-4 rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC]/30 hover:bg-white hover:border-indigo-200 hover:shadow-md transition-all cursor-pointer group/item"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700 font-black">
                                                    {group.student_name?.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-[#0F172A] group-hover/item:text-indigo-700 transition-colors">{group.student_name}</p>
                                                    <p className="text-xs text-[#94A3B8] font-bold uppercase tracking-widest">
                                                        {group.submissions.length} submission{group.submissions.length > 1 ? 's' : ''}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronRight size={18} className="text-[#94A3B8] group-hover/item:text-indigo-600" />
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {quizSubmissions.map(sub => (
                                        <div 
                                            key={sub.id} 
                                            onClick={() => handleViewStudentResult(sub.student_id, sub.id)}
                                            className="flex items-center justify-between p-4 rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC]/30 hover:bg-white hover:border-indigo-200 hover:shadow-md transition-all cursor-pointer group/item"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700 font-black">
                                                    {sub.student_name?.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-[#0F172A] group-hover/item:text-indigo-700 transition-colors">{sub.student_name}</p>
                                                    <p className="text-xs text-[#94A3B8] font-bold uppercase tracking-widest">{sub.submitted_at}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className={`text-lg font-black ${sub.passed ? 'text-green-600' : 'text-red-500'}`}>
                                                    {sub.score}/{sub.total_mark}
                                                </p>
                                                <p className="text-[10px] font-black uppercase tracking-widest text-[#94A3B8]">
                                                    {sub.passed ? 'Passed' : 'Failed'}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="p-6 border-t border-[#F1F5F9] bg-[#F8FAFC]/50 flex justify-end">
                            <button onClick={() => setSubmissionsModalOpen(false)} className="px-8 py-3 rounded-2xl font-bold bg-[#0F172A] text-white hover:bg-black transition-colors">Done</button>
                        </div>
                    </div>
                </div>
            )}

            {assignmentStudentModalOpen && selectedAssignmentStudent && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm z-[280] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-8 border-b border-[#F1F5F9] bg-[#F8FAFC]/50 flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">{selectedAssignmentStudent.student_name}</h2>
                                <p className="text-[#64748B] text-sm font-medium mt-1">Submitted files for <span className="text-indigo-600 font-bold">{selectedQuiz?.title}</span></p>
                            </div>
                            <button onClick={() => setAssignmentStudentModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-[#E2E8F0] shadow-sm text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-8 max-h-[60vh] overflow-y-auto custom-scrollbar space-y-3">
                            {selectedAssignmentStudent.submissions.map((sub) => (
                                <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => window.open(sub.submission_url, '_blank', 'noopener,noreferrer')}
                                    className="w-full text-left p-4 rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC]/30 hover:bg-white hover:border-indigo-200 hover:shadow-md transition-all"
                                >
                                    <p className="text-sm font-bold text-indigo-700 break-all">{sub.submission_url}</p>
                                    <p className="text-[10px] text-[#94A3B8] font-bold uppercase tracking-widest mt-2">{sub.submitted_at}</p>
                                </button>
                            ))}
                        </div>
                        <div className="p-6 border-t border-[#F1F5F9] bg-[#F8FAFC]/50 flex justify-end">
                            <button onClick={() => setAssignmentStudentModalOpen(false)} className="px-8 py-3 rounded-2xl font-bold bg-[#0F172A] text-white hover:bg-black transition-colors">Close</button>
                        </div>
                    </div>
                </div>
            )}

            {addStudentsOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm z-[260] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-lg rounded-[28px] shadow-2xl overflow-hidden">
                        <div className="p-6 border-b border-[#F1F5F9] flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-extrabold text-[#0F172A]">Add Students to Course</h2>
                                <p className="text-sm text-[#64748B] mt-1">Select one or more students to enroll</p>
                            </div>
                            <button onClick={() => setAddStudentsOpen(false)} className="w-9 h-9 rounded-full bg-[#F8FAFC] flex items-center justify-center">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="p-4 border-b border-[#F1F5F9] space-y-3 bg-[#F8FAFC]/60">
                            <div className="relative">
                                <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" size={16} />
                                <input
                                    type="text"
                                    placeholder="ابحث بالاسم أو البريد..."
                                    value={addStudentSearch}
                                    onChange={(e) => setAddStudentSearch(e.target.value)}
                                    className="w-full pr-10 pl-4 py-2.5 border border-[#E2E8F0] rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                                />
                            </div>
                            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                                <p className="text-[#64748B] font-semibold">
                                    {addStudentSearch.trim()
                                        ? `${filteredEligibleStudents.length} نتيجة · ${filteredEligibleSelectedCount} محدد`
                                        : `${eligibleStudents.length} طالب متاح · ${selectedStudentIds.length} محدد`}
                                </p>
                                {filteredEligibleStudents.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => toggleAllFilteredEligible(!allFilteredEligibleSelected)}
                                        className="font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg hover:bg-indigo-50"
                                    >
                                        {allFilteredEligibleSelected ? 'إلغاء تحديد المعروض' : 'تحديد كل المعروض'}
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="max-h-[42vh] overflow-y-auto p-4 space-y-2 custom-scrollbar">
                            {loadingEligible ? (
                                <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-indigo-600" /></div>
                            ) : filteredEligibleStudents.length === 0 ? (
                                <p className="text-center text-[#94A3B8] py-10 font-medium">No available students to add</p>
                            ) : (
                                filteredEligibleStudents.map((s) => (
                                    <label
                                        key={s.student_id}
                                        className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                            selectedStudentIds.includes(s.student_id)
                                                ? 'border-indigo-300 bg-indigo-50'
                                                : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedStudentIds.includes(s.student_id)}
                                            onChange={() => toggleStudentSelection(s.student_id)}
                                            className="w-4 h-4 accent-indigo-600"
                                        />
                                        <div>
                                            <p className="font-bold text-[#0F172A] text-sm">{s.student_name}</p>
                                            <p className="text-xs text-[#94A3B8]">{s.student_email}</p>
                                        </div>
                                    </label>
                                ))
                            )}
                        </div>
                        <div className="p-4 border-t border-[#F1F5F9] flex justify-end gap-3">
                            <button onClick={() => setAddStudentsOpen(false)} className="px-5 py-2.5 rounded-xl font-bold text-[#64748B]">Cancel</button>
                            <button
                                onClick={handleBulkEnroll}
                                disabled={bulkEnrolling || selectedStudentIds.length === 0}
                                className="px-6 py-2.5 rounded-xl font-bold bg-[#0F172A] text-white disabled:opacity-50 flex items-center gap-2"
                            >
                                {bulkEnrolling && <Loader2 className="animate-spin w-4 h-4" />}
                                Enroll {selectedStudentIds.length > 0 ? `(${selectedStudentIds.length})` : ''}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {videoInsightsLesson && (
                <VideoLessonInsightsModal
                    lesson={videoInsightsLesson}
                    onClose={() => setVideoInsightsLesson(null)}
                />
            )}

            {/* Detailed Result Modal */}
            {resultModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/40 backdrop-blur-sm z-[300] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-3xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                        <div className="p-8 border-b border-[#F1F5F9] flex justify-between items-center shrink-0">
                            <div>
                                <h2 className="text-2xl font-black text-[#0F172A] tracking-tight">Student Performance</h2>
                                <p className="text-[#64748B] text-sm font-bold uppercase tracking-widest mt-1">Quiz Answer Breakdown</p>
                            </div>
                            <button onClick={() => setResultModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar space-y-8">
                            {loadingResult ? (
                                <div className="py-20 flex flex-col items-center">
                                    <Loader2 className="animate-spin text-indigo-600 w-10 h-10 mb-4" />
                                    <p className="text-[#64748B] font-bold">Analyzing answers...</p>
                                </div>
                            ) : selectedStudentResult ? (
                                <>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                        <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 mb-1">Total Score</p>
                                            <p className="text-xl font-black text-amber-900">{selectedStudentResult.total_score}/{selectedStudentResult.total_mark}</p>
                                        </div>
                                        <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 mb-1">Status</p>
                                            <p className={`text-xl font-black ${selectedStudentResult.passed ? 'text-indigo-900' : 'text-red-900'}`}>{selectedStudentResult.passed ? 'PASSED' : 'FAILED'}</p>
                                        </div>
                                        <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mb-1">Accuracy</p>
                                            <p className="text-xl font-black text-emerald-900">{Math.round((selectedStudentResult.total_score/selectedStudentResult.total_mark)*100)}%</p>
                                        </div>
                                        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1">Submitted</p>
                                            <p className="text-[13px] font-black text-slate-900 leading-tight">{selectedStudentResult.submitted_at}</p>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <h3 className="text-lg font-black text-[#0F172A] flex items-center gap-2">
                                            <ListIcon size={18} className="text-indigo-600" /> Question Detailed View
                                        </h3>
                                        {selectedStudentResult.questions_breakdown?.map((item, id) => (
                                            <div key={id} className={`p-6 rounded-[24px] border-2 transition-all ${item.correct ? 'border-emerald-100 bg-emerald-50/20' : 'border-red-100 bg-red-50/20'}`}>
                                                <div className="flex justify-between items-start gap-4 mb-4">
                                                    <p className="font-bold text-[#0F172A] text-lg">
                                                        <span className="text-indigo-600 mr-2">Q{id+1}.</span> {item.question_text}
                                                    </p>
                                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter ${item.correct ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}`}>
                                                        {item.correct ? 'Correct' : 'Incorrect'}
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm font-semibold">
                                                    <div className="bg-white/60 p-3 rounded-xl border border-white">
                                                        <p className="text-[10px] font-black text-[#94A3B8] uppercase mb-1">Student Answer</p>
                                                        <p className={item.correct ? 'text-emerald-700' : 'text-red-600'}>
                                                            {item.student_answer_text || (item.student_option_id ? `ID: ${item.student_option_id}` : 'No Answer')}
                                                        </p>
                                                    </div>
                                                    <div className="bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                                                        <p className="text-[10px] font-black text-emerald-600 uppercase mb-1">Correct Solution</p>
                                                        <p className="text-emerald-900">
                                                            {item.correct_option_text || (item.correct_option_id ? `ID: ${item.correct_option_id}` : 'N/A')}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : null}
                        </div>
                        <div className="p-6 border-t border-[#F1F5F9] bg-[#F8FAFC]/50 flex justify-end shrink-0">
                            <button onClick={() => setResultModalOpen(false)} className="px-8 py-3 rounded-2xl font-bold border-2 border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] transition-colors">Close Review</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── Copy Unit Modal ──────────────────────────────────────────── */}
            {copyUnitModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/50 backdrop-blur-sm flex items-center justify-center p-4 z-[200] animate-in fade-in duration-200">
                    <div className="bg-white rounded-[28px] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="p-6 border-b border-[#F1F5F9] flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                                    <Copy size={18} className="text-indigo-600" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-extrabold text-[#0F172A] tracking-tight">نسخ الوحدة</h2>
                                    <p className="text-xs text-[#64748B] font-semibold mt-0.5 truncate max-w-[220px]">{copyUnitSource?.title}</p>
                                </div>
                            </div>
                            <button onClick={() => setCopyUnitModalOpen(false)} className="w-9 h-9 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        {/* Course List */}
                        <div className="p-4 max-h-[380px] overflow-y-auto space-y-2">
                            <p className="text-[11px] font-black text-[#94A3B8] uppercase tracking-widest px-2 mb-3">اختر الكورس المراد النسخ إليه</p>
                            {myCourses.length === 0 ? (
                                <div className="py-10 text-center">
                                    <Loader2 className="animate-spin mx-auto text-indigo-400 mb-2" size={28} />
                                    <p className="text-sm text-[#64748B] font-semibold">جاري التحميل...</p>
                                </div>
                            ) : (
                                myCourses.map(c => (
                                    <button
                                        key={c.id}
                                        disabled={copyUnitSaving}
                                        onClick={() => handleCopyUnit(c.id)}
                                        className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-[#E2E8F0] hover:border-indigo-300 hover:bg-indigo-50/60 transition-all text-left group disabled:opacity-50"
                                    >
                                        {copyUnitSaving ? (
                                            <Loader2 size={16} className="animate-spin text-indigo-500 shrink-0" />
                                        ) : (
                                            <div className="w-7 h-7 rounded-lg bg-[#F1F5F9] group-hover:bg-indigo-100 flex items-center justify-center shrink-0 transition-colors">
                                                <Layers size={14} className="text-[#64748B] group-hover:text-indigo-600 transition-colors" />
                                            </div>
                                        )}
                                        <span className="font-bold text-[#0F172A] text-sm truncate">{c.title}</span>
                                        <ChevronRight size={14} className="ml-auto text-[#94A3B8] group-hover:text-indigo-500 shrink-0 transition-colors" />
                                    </button>
                                ))
                            )}
                        </div>

                        <div className="p-4 border-t border-[#F1F5F9] bg-[#F8FAFC]">
                            <button onClick={() => setCopyUnitModalOpen(false)} className="w-full h-11 rounded-xl font-bold text-[#64748B] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] transition-colors text-sm">
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── Copy Lesson Modal ────────────────────────────────────────── */}
            {copyLessonModalOpen && (
                <div className="fixed inset-0 lg:left-[260px] bg-[#0F172A]/50 backdrop-blur-sm flex items-center justify-center p-4 z-[200] animate-in fade-in duration-200">
                    <div className="bg-white rounded-[28px] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="p-6 border-b border-[#F1F5F9] flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                                    <Copy size={18} className="text-indigo-600" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-extrabold text-[#0F172A] tracking-tight">نسخ الدرس</h2>
                                    <p className="text-xs text-[#64748B] font-semibold mt-0.5 truncate max-w-[220px]">{copyLessonSource?.title}</p>
                                </div>
                            </div>
                            <button onClick={() => setCopyLessonModalOpen(false)} className="w-9 h-9 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        {/* Step Indicator */}
                        <div className="px-6 pt-4 flex items-center gap-2">
                            <div className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest transition-colors ${copyLessonStep === 'course' ? 'text-indigo-600' : 'text-[#94A3B8]'}`}>
                                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black transition-colors ${copyLessonStep === 'course' ? 'bg-indigo-600 text-white' : 'bg-green-500 text-white'}`}>
                                    {copyLessonStep === 'course' ? '1' : <CheckCircle size={12} />}
                                </div>
                                الكورس
                            </div>
                            <ChevronRight size={12} className="text-[#CBD5E1]" />
                            <div className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest transition-colors ${copyLessonStep === 'unit' ? 'text-indigo-600' : 'text-[#94A3B8]'}`}>
                                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black transition-colors ${copyLessonStep === 'unit' ? 'bg-indigo-600 text-white' : 'bg-[#E2E8F0] text-[#94A3B8]'}`}>2</div>
                                الوحدة
                            </div>
                        </div>

                        {/* Content */}
                        <div className="p-4 max-h-[340px] overflow-y-auto space-y-2">
                            {copyLessonStep === 'course' ? (
                                <>
                                    <p className="text-[11px] font-black text-[#94A3B8] uppercase tracking-widest px-2 mb-3">اختر الكورس</p>
                                    {myCourses.length === 0 ? (
                                        <div className="py-10 text-center">
                                            <Loader2 className="animate-spin mx-auto text-indigo-400 mb-2" size={28} />
                                        </div>
                                    ) : (
                                        myCourses.map(c => (
                                            <button
                                                key={c.id}
                                                onClick={() => handleCopyLessonSelectCourse(c)}
                                                className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-[#E2E8F0] hover:border-indigo-300 hover:bg-indigo-50/60 transition-all text-left group"
                                            >
                                                <div className="w-7 h-7 rounded-lg bg-[#F1F5F9] group-hover:bg-indigo-100 flex items-center justify-center shrink-0 transition-colors">
                                                    <Layers size={14} className="text-[#64748B] group-hover:text-indigo-600 transition-colors" />
                                                </div>
                                                <span className="font-bold text-[#0F172A] text-sm truncate">{c.title}</span>
                                                <ChevronRight size={14} className="ml-auto text-[#94A3B8] group-hover:text-indigo-500 shrink-0 transition-colors" />
                                            </button>
                                        ))
                                    )}
                                </>
                            ) : (
                                <>
                                    <div className="flex items-center gap-2 mb-3 px-2">
                                        <button
                                            onClick={() => { setCopyLessonStep('course'); setCopyLessonSelectedCourse(null); }}
                                            className="flex items-center gap-1 text-[11px] font-black text-indigo-500 hover:text-indigo-700 uppercase tracking-widest transition-colors"
                                        >
                                            <ChevronLeft size={12} /> رجوع
                                        </button>
                                        <span className="text-[11px] font-black text-[#94A3B8] uppercase tracking-widest truncate">
                                            الوحدات في: {copyLessonSelectedCourse?.title}
                                        </span>
                                    </div>
                                    {copyLessonUnitsLoading ? (
                                        <div className="py-10 text-center">
                                            <Loader2 className="animate-spin mx-auto text-indigo-400 mb-2" size={28} />
                                            <p className="text-sm text-[#64748B] font-semibold">جاري تحميل الوحدات...</p>
                                        </div>
                                    ) : copyLessonUnits.length === 0 ? (
                                        <div className="py-10 text-center">
                                            <p className="text-sm font-bold text-[#0F172A]">لا توجد وحدات في هذا الكورس</p>
                                            <p className="text-xs text-[#94A3B8] mt-1">قم بإضافة وحدات أولاً</p>
                                        </div>
                                    ) : (
                                        copyLessonUnits.sort((a,b) => a.sort_order - b.sort_order).map(u => (
                                            <button
                                                key={u.id}
                                                disabled={copyLessonSaving}
                                                onClick={() => handleCopyLesson(u.id)}
                                                className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-[#E2E8F0] hover:border-indigo-300 hover:bg-indigo-50/60 transition-all text-left group disabled:opacity-50"
                                            >
                                                {copyLessonSaving ? (
                                                    <Loader2 size={16} className="animate-spin text-indigo-500 shrink-0" />
                                                ) : (
                                                    <div className="w-6 h-6 rounded-lg bg-[#F1F5F9] group-hover:bg-indigo-100 flex items-center justify-center shrink-0 transition-colors text-[10px] font-black text-[#64748B] group-hover:text-indigo-600">
                                                        {u.sort_order}
                                                    </div>
                                                )}
                                                <span className="font-bold text-[#0F172A] text-sm truncate">{u.title}</span>
                                                <CheckCircle size={14} className="ml-auto text-[#E2E8F0] group-hover:text-indigo-500 shrink-0 transition-colors" />
                                            </button>
                                        ))
                                    )}
                                </>
                            )}
                        </div>

                        <div className="p-4 border-t border-[#F1F5F9] bg-[#F8FAFC]">
                            <button onClick={() => setCopyLessonModalOpen(false)} className="w-full h-11 rounded-xl font-bold text-[#64748B] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] transition-colors text-sm">
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

export default CourseCurriculum;
