import { useState, useEffect } from 'react';
import { useNavigate, NavLink, useLocation } from 'react-router-dom';
import api from '../api/axios';
import {
    LayoutDashboard, Users, BookOpen, LogOut, Settings,
    Bell, Search, Plus, PieChart, MessageSquare, BarChart3, Grid, GraduationCap, ClipboardList, Menu, X, Megaphone
} from 'lucide-react';


const Layout = ({ children }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [settings, setSettings] = useState(null);
    const rawUser = JSON.parse(localStorage.getItem('user') || '{}');
    const user = rawUser.user || rawUser; // Handle nested user object
    const isAdmin = user.role === 'admin';
    const isAssistant = user.role === 'assistant';
    const isImpersonating = !!localStorage.getItem('impersonation_admin_token');
    const impersonatedTeacherName = localStorage.getItem('impersonation_teacher_name') || user.name;

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await api.get('/settings/1');
            setSettings(res.data.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('impersonation_admin_token');
        localStorage.removeItem('impersonation_admin_user');
        localStorage.removeItem('impersonation_teacher_name');
        localStorage.clear();
        navigate('/login');
    };

    const exitImpersonation = () => {
        const adminToken = localStorage.getItem('impersonation_admin_token');
        const adminUser = localStorage.getItem('impersonation_admin_user');
        if (adminToken) localStorage.setItem('token', adminToken);
        if (adminUser) localStorage.setItem('user', adminUser);
        localStorage.removeItem('impersonation_admin_token');
        localStorage.removeItem('impersonation_admin_user');
        localStorage.removeItem('impersonation_teacher_name');
        navigate('/admin/teachers');
    };

    // Close sidebar on navigation (mobile)
    useEffect(() => {
        setIsSidebarOpen(false);
    }, [location.pathname]);

    return (
        <div className="flex min-h-screen bg-[#F8FAFC]">
            {/* Mobile Backdrop */}
            {isSidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[900] lg:hidden"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`sidebar shadow-sm ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} z-[1000]`}>
                <div className="flex items-center justify-between mb-10 px-2 lg:block">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center text-white overflow-hidden border border-slate-100 shadow-sm">
                            {settings?.logo_url ? (
                                <img src={settings.logo_url} className="w-full h-full object-contain" alt="Logo" />
                            ) : (
                                <Grid className="text-indigo-900" size={22} />
                            )}
                        </div>
                        <h2 className="text-xl font-extrabold text-[#1e293b] tracking-tight whitespace-nowrap">
                            {settings?.app_name || (isAdmin ? 'Admin' : 'Teacher')}
                        </h2>
                    </div>
                    <button 
                        onClick={() => setIsSidebarOpen(false)}
                        className="p-2 lg:hidden text-[#64748B]"
                    >
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 space-y-1">
                    {!isAssistant && (
                        <NavLink to={isAdmin ? "/admin" : "/teacher"} end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                            <LayoutDashboard size={20} /> <span className="nav-text">Overview</span>
                        </NavLink>
                    )}

                    {isAdmin ? (
                        <>
                            <NavLink to="/admin/teachers" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <Users size={20} /> <span className="nav-text">Teachers</span>
                            </NavLink>
                            <NavLink to="/admin/students" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <Users size={20} /> <span className="nav-text">Students</span>
                            </NavLink>
                            <NavLink to="/admin/subjects" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <BookOpen size={20} /> <span className="nav-text">Subjects</span>
                            </NavLink>
                            <NavLink to="/admin/grades" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <GraduationCap size={20} /> <span className="nav-text">Grades</span>
                            </NavLink>
                        </>
                    ) : (
                        <>
                            <NavLink to="/teacher/courses" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <BookOpen size={20} /> <span className="nav-text">Courses</span>
                            </NavLink>
                            <NavLink to="/teacher/students" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <Users size={20} /> <span className="nav-text">Students</span>
                            </NavLink>
                            {!isAssistant && (
                                <>
                                    <NavLink to="/teacher/parents" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                        <PieChart size={20} /> <span className="nav-text">Parents</span>
                                    </NavLink>
                                    <NavLink to="/teacher/grades" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                        <GraduationCap size={20} /> <span className="nav-text">Grades</span>
                                    </NavLink>
                                    <NavLink to="/teacher/current-exams" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                        <ClipboardList size={20} /> <span className="nav-text">Current Exams</span>
                                    </NavLink>
                                    <NavLink to="/teacher/announcement" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                        <Megaphone size={20} /> <span className="nav-text">الإعلان</span>
                                    </NavLink>
                                    {user.role === 'teacher' && (
                                        <NavLink to="/teacher/assistants" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                            <Users size={20} /> <span className="nav-text">Assistants</span>
                                        </NavLink>
                                    )}
                                </>
                            )}
                        </>
                    )}

                    {isAdmin ? (
                        <NavLink to="/admin/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                            <Settings size={20} /> <span className="nav-text">Platform Settings</span>
                        </NavLink>
                    ) : (
                        !isAssistant && (
                            <NavLink to="/profile" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                                <Settings size={20} /> <span className="nav-text">Profile</span>
                            </NavLink>
                        )
                    )}
                </nav>

                <div className="mt-auto pt-6">
                    <button onClick={handleLogout} className="nav-link w-full text-red-500 hover:bg-red-50/50">
                        <LogOut size={20} /> <span className="nav-text">Logout</span>
                    </button>
                </div>
            </aside>

            {/* Main Wrapper */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                {/* Top bar */}
                <header className="h-20 bg-white border-b border-[#E2E8F0] flex items-center justify-between px-4 lg:px-10 sticky top-0 z-[90]">
                    <div className="flex items-center gap-4 flex-1">
                        <button 
                            onClick={() => setIsSidebarOpen(true)}
                            className="p-2 lg:hidden text-indigo-900 bg-indigo-50 rounded-lg"
                        >
                            <Menu size={24} />
                        </button>
                        
                        <div className="hidden md:block flex-1 max-w-md">
                            <div className="relative group">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94a3b8] group-focus-within:text-indigo-600 transition-colors" size={18} />
                                <input
                                    className="w-full bg-[#F1F5F9] border-none h-11 pl-12 pr-4 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-100 transition-all outline-none"
                                    placeholder="Search..."
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 lg:gap-6">
                        {!isAdmin && !isAssistant && (
                            <button className="hidden sm:flex btn-primary !px-4 lg:!px-5" onClick={() => navigate('/teacher/courses')}>
                                <Plus size={20} /> <span className="hidden lg:inline">Add Course</span>
                            </button>
                        )}
                        <button className="p-2 lg:p-2.5 text-[#64748B] hover:bg-[#F1F5F9] rounded-xl transition-all relative">
                            <Bell size={22} />
                            <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-indigo-600 rounded-full border-2 border-white" />
                        </button>
                        <div className="h-10 w-[1px] bg-[#E2E8F0] hidden sm:block" />
                        <div className="flex items-center gap-3 shrink-0">
                            {isAdmin ? (
                                <div className="w-10 h-10 rounded-full overflow-hidden border border-[#E2E8F0] bg-white flex items-center justify-center">
                                    {settings?.logo_url ? (
                                        <img src={settings.logo_url} className="w-full h-full object-contain p-1" alt="Platform logo" />
                                    ) : (
                                        <Grid className="text-indigo-900" size={20} />
                                    )}
                                </div>
                            ) : (
                                <img src={user.profile_image_url || `https://ui-avatars.com/api/?name=${user.name || 'User'}&background=random`} className="avatar-img" alt="" />
                            )}
                        </div>
                    </div>
                </header>

                {/* Content Area */}
                <main className="main-content flex-1 overflow-y-auto lg:!ml-[260px]">
                    {isImpersonating && (
                        <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-amber-900">
                                Viewing dashboard as <span className="font-bold">{impersonatedTeacherName}</span>
                            </p>
                            <button
                                onClick={exitImpersonation}
                                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-bold hover:bg-amber-700 transition-colors"
                            >
                                Exit to Admin
                            </button>
                        </div>
                    )}
                    <div className="max-w-[1400px] mx-auto animate-fade">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
};

export default Layout;
