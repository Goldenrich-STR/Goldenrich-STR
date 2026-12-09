import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Building2, Mail, Lock, Phone, User, MapPin, ArrowLeft, ShieldCheck, Star, Eye, EyeOff, X, Search, ChevronDown, Check } from 'lucide-react';
import { authAPI, apiClient, getApiErrorMessage } from '../services/api';
import LegalLinks from '../components/LegalLinks';
import SEO from '../components/SEO';
import { INDIAN_CITIES } from '../lib/indianCities';

const OTP_VALIDITY_SECONDS = 120;
const normalizeRoleKey = (value) => String(value || '').toLowerCase().replace(/[\s-]+/g, '_');

const AssignmentSearchSelect = ({ label, value, onChange, options, codeKey, placeholder, emptyLabel }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const safeOptions = Array.isArray(options) ? options : [];
  const selected = safeOptions.find((item) => item?.[codeKey] === value);
  const displayCode = selected?.[codeKey] ? String(selected[codeKey]) : '';
  const displayName = selected?.full_name ? String(selected.full_name) : 'Assigned user';
  const displayValue = open ? query : selected ? displayCode : '';
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? safeOptions.filter((item) => `${item?.[codeKey] || ''} ${item?.full_name || ''}`.toLowerCase().includes(normalizedQuery))
    : safeOptions;

  return (
    <div className="space-y-1">
      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide ml-0.5">{label}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          autoComplete="off"
          className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-10 pr-10 text-sm font-semibold text-charcoal outline-none transition focus:border-charcoal focus:shadow-sm"
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          placeholder={placeholder}
          spellCheck={false}
          type="search"
          value={displayValue}
        />
        <ChevronDown className={`pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition ${open ? 'rotate-180' : ''}`} />
        {selected && !open && (
          <p className="mt-1.5 break-all px-1 text-xs font-semibold leading-snug text-gray-600">{displayCode} - {displayName}</p>
        )}
        {open && (
          <div className="absolute left-0 right-0 top-full z-[9999] mt-2 max-h-56 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-2xl">
            {filteredOptions.length ? filteredOptions.map((item) => {
              const code = item?.[codeKey] ? String(item[codeKey]) : '';
              const isSelected = code === value;
              return (
                <button
                  key={item.user_id || code}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange(code);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${isSelected ? 'bg-[#f7efd2]' : 'hover:bg-gray-55'}`}
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-extrabold text-charcoal">
                      <span className="break-all">{code}</span>
                      {item.assignment_type && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700">{String(item.assignment_type).replace('_', ' ')}</span>}
                    </span>
                    <span className="block break-words text-xs font-semibold text-gray-500">{item?.full_name ? String(item.full_name) : 'No name available'}</span>
                  </span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                </button>
              );
            }) : <p className="px-3 py-3 text-sm font-semibold text-gray-500">{emptyLabel}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

const AuthPage = ({ isAdminLogin = false, isMdLogin = false, defaultRole = null }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, adminLogin, register, logout, refreshUser } = useAuth();
  const forcedLogoutHandled = useRef(false);
  const cityFieldRef = useRef(null);
  const otpTimerRef = useRef(null);
  const otpInputRefs = useRef([]);
  const searchParams = new URLSearchParams(window.location.search);
  const forceLogin = searchParams.get('force_login') === '1';
  const requestedNext = searchParams.get('next') || '';
  const isHostRoute = defaultRole === 'host' || location.pathname === '/register/host' || location.pathname === '/host/register';
  const initialRole = isHostRoute || searchParams.get('role') === 'host' ? 'host' : 'guest';
  const [isLogin, setIsLogin] = useState(!location.pathname.includes('/register'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [registerPasswordError, setRegisterPasswordError] = useState('');
  
  const rememberedEmail = (() => {
    try { return localStorage.getItem('xspace360_remember_email') || ''; } catch (err) { return ''; }
  })();
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedEmail));
  const [loginData, setLoginData] = useState({
    email: rememberedEmail,
    password: ''
  });
  
  const [registerData, setRegisterData] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    city: '',
    role: initialRole,
    lg_code: '',
    employee_code: '',
    terms_accepted: false
  });
  
  const [showOTPVerification, setShowOTPVerification] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpSecondsRemaining, setOtpSecondsRemaining] = useState(0);
  const [availableBrokers, setAvailableBrokers] = useState([]);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);

  const hostSecondaryOptions = useMemo(() => {
    return availableEmployees;
  }, [availableEmployees]);
  const hostSecondaryCopy = {
    label: 'Telecaller LG Code',
    placeholder: 'Select telecaller',
    emptyLabel: 'No telecaller code found',
    codeKey: 'employee_code',
  };

  const getGuestPostAuthPath = () => {
    try {
      const rawIntent = sessionStorage.getItem('xspace360_booking_intent');
      if (rawIntent) {
        const intent = JSON.parse(rawIntent);
        if (intent?.path?.startsWith('/property/')) {
          return intent.next || intent.path;
        }
      }
    } catch (err) {
      sessionStorage.removeItem('xspace360_booking_intent');
    }
    if (requestedNext.startsWith('/property/') || requestedNext.startsWith('/guest/')) {
      return requestedNext;
    }
    return '/guest/browse';
  };

  useEffect(() => {
    if (forceLogin && !forcedLogoutHandled.current) {
      forcedLogoutHandled.current = true;
      logout();
    }
  }, [forceLogin, logout]);

  useEffect(() => {
    setIsLogin(!location.pathname.includes('/register'));
    setRegisterPasswordError('');
  }, [location.pathname]);

  useEffect(() => {
    const isHost = isHostRoute || new URLSearchParams(location.search).get('role') === 'host';
    const targetRole = isHost ? 'host' : 'guest';
    setRegisterData(prev => prev.role === targetRole ? prev : { ...prev, role: targetRole });
  }, [location.pathname, location.search, isHostRoute]);

  const handleRoleChange = (newRole) => {
    setRegisterData(prev => ({ ...prev, role: newRole }));
    if (newRole === 'host') {
      navigate('/register/host', { replace: true });
    } else {
      navigate('/register', { replace: true });
    }
  };

  useEffect(() => {
    return () => {
      if (otpTimerRef.current) {
        clearInterval(otpTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const ssoError = params.get('sso_error');
    if (!ssoError) {
      return;
    }
    const messages = {
      invalid_state: 'GRP SSO session expired or was opened from an old tab. Please click Login with GRP again.',
      missing_code: 'GRP SSO did not return an authorization code. Please try again.',
      sso_not_configured: 'GRP SSO is not configured on this server.',
      sso_callback_failed: 'GRP SSO could not be completed. Please try again.',
      grp_authorize_loop: 'GRP authorize page redirected back to X-Space360 before completing login. Please ask GRP team to fix their OAuth authorize endpoint.',
    };
    setIsLogin(true);
    setError(messages[ssoError] || `GRP SSO failed: ${ssoError}`);
  }, [location.search]);

  useEffect(() => {
    const fetchBrokersAndEmployees = async () => {
      try {
        const response = await apiClient.get('/auth/public/brokers-and-employees');
        if (response.data) {
          setAvailableBrokers(response.data.brokers || []);
          setAvailableEmployees(response.data.employees || []);
        }
      } catch (err) {
        console.error('Failed to fetch brokers and employees:', err);
      }
    };
    fetchBrokersAndEmployees();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (cityFieldRef.current && !cityFieldRef.current.contains(event.target)) {
        setCityDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCities = useMemo(() => {
    const query = registerData.city.trim().toLowerCase();
    if (!query) return INDIAN_CITIES;
    return INDIAN_CITIES.filter((city) => city.toLowerCase().includes(query));
  }, [registerData.city]);

  const otpTimerLabel = useMemo(() => {
    const minutes = String(Math.floor(otpSecondsRemaining / 60)).padStart(2, '0');
    const seconds = String(otpSecondsRemaining % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }, [otpSecondsRemaining]);

  const otpDigits = useMemo(() => otp.padEnd(6, ' ').slice(0, 6).split('').map((digit) => digit.trim()), [otp]);

  const startOtpTimer = () => {
    if (otpTimerRef.current) {
      clearInterval(otpTimerRef.current);
    }
    setOtpSecondsRemaining(OTP_VALIDITY_SECONDS);
    otpTimerRef.current = setInterval(() => {
      setOtpSecondsRemaining((current) => {
        if (current <= 1) {
          clearInterval(otpTimerRef.current);
          otpTimerRef.current = null;
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  };

  const resetOtpFlow = () => {
    if (otpTimerRef.current) {
      clearInterval(otpTimerRef.current);
      otpTimerRef.current = null;
    }
    setOtp('');
    setOtpSecondsRemaining(0);
    setShowOTPVerification(false);
  };

  const handleOtpBoxChange = (index, value) => {
    const digits = value.replace(/\D/g, '').slice(0, 6 - index);
    const nextOtp = otp.padEnd(6, ' ').slice(0, 6).split('');

    if (!digits) {
      nextOtp[index] = ' ';
      setOtp(nextOtp.join('').slice(0, 6));
      return;
    }

    digits.split('').forEach((digit, offset) => {
      nextOtp[index + offset] = digit;
    });

    setOtp(nextOtp.join('').slice(0, 6));
    const nextFocusIndex = Math.min(index + digits.length, 5);
    otpInputRefs.current[nextFocusIndex]?.focus();
  };

  const handleOtpBoxKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const getPasswordRules = (password) => ({
    'Minimum 8 characters': password.length >= 8,
    'Maximum 32 characters': password.length <= 32,
    'At least 1 uppercase letter (A-Z)': /[A-Z]/.test(password),
    'At least 1 lowercase letter (a-z)': /[a-z]/.test(password),
    'At least 1 number (0-9)': /[0-9]/.test(password),
    'At least 1 special character': /[^A-Za-z0-9\s]/.test(password),
    'No spaces allowed': !/\s/.test(password),
  });

  const getPasswordError = (password) => {
    if (!password) return 'Please enter password';
    const rules = getPasswordRules(password);
    const failedRule = Object.entries(rules).find(([, passed]) => !passed);
    return failedRule ? failedRule[0] : '';
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    const result = isAdminLogin
      ? await adminLogin(loginData.email, loginData.password)
      : await login(loginData.email, loginData.password);
    
    if (result.success) {
      try {
        if (rememberMe) localStorage.setItem('xspace360_remember_email', loginData.email);
        else localStorage.removeItem('xspace360_remember_email');
      } catch (err) { /* storage unavailable */ }
      let authenticatedUser = result.user;
      if (refreshUser) {
        const refreshedUser = await refreshUser();
        authenticatedUser = refreshedUser || result.user;
      }

      const userRole = authenticatedUser.role;
      if (userRole === 'guest') {
        const pendingProp = sessionStorage.getItem('pending_wishlist_property');
        if (pendingProp) {
          try {
            const currentWishlist = JSON.parse(localStorage.getItem('guest_wishlist')) || [];
            if (!currentWishlist.includes(pendingProp)) {
              currentWishlist.push(pendingProp);
              localStorage.setItem('guest_wishlist', JSON.stringify(currentWishlist));
            }
          } catch (e) {
            console.error('Failed to restore pending wishlist', e);
          }
          sessionStorage.removeItem('pending_wishlist_property');
        }
      }
      const mdKey = [
        authenticatedUser.admin_role_key,
        authenticatedUser.designation,
        authenticatedUser.department,
      ].filter(Boolean).join(' ').toLowerCase().replace(/[\s-]+/g, '_');
      const isManagingDirector = userRole === 'admin' && mdKey.includes('managing_director');
      if (isMdLogin && !isManagingDirector) {
        logout();
        setError('Access denied. Only Managing Director account is allowed.');
        setLoading(false);
        return;
      }
      if (isAdminLogin && !isMdLogin && (userRole !== 'admin' || isManagingDirector)) {
        logout();
        setError('Access denied. Only administrators are allowed.');
        setLoading(false);
        return;
      }
      if (isManagingDirector) {
        navigate('/md/dashboard');
      } else if (userRole === 'admin') {
        navigate('/admin/dashboard');
      } else if (userRole === 'host') {
        const savedResumePath = result.user?.user_id
          ? localStorage.getItem(`host_resume_path_${result.user.user_id}`)
          : null;
        navigate(
          requestedNext.startsWith('/host/')
            ? requestedNext
            : (savedResumePath || '/host/dashboard')
        );
      } else if (userRole === 'broker') {
        navigate('/broker/dashboard');
      } else if (userRole === 'employee' || userRole === 'telecaller') {
        const adminRole = normalizeRoleKey(
          authenticatedUser?.admin_role_key || authenticatedUser?.designation || authenticatedUser?.role
        );
        if (adminRole === 'telecaller') {
          navigate('/telecaller/dashboard');
        } else if (adminRole === 'rm' || adminRole === 'relationship_manager') {
          navigate('/broker/dashboard');
        } else {
          navigate('/employee/dashboard');
        }
      } else {
        navigate(getGuestPostAuthPath());
      }
    } else {
      setError(result.error);
    }
    
    setLoading(false);
  };

  const handleGoldenRichSso = () => {
    const backendUrl = (apiClient.defaults.baseURL || '').replace(/\/$/, '');
    window.location.href = `${backendUrl}/api/auth/sso/goldenrich/login?force=1`;
  };

  const sendOTP = async () => {
    if (!registerData.phone) {
      setError('Please enter phone number');
      return;
    }
    const passwordError = getPasswordError(registerData.password);
    if (passwordError) {
      setRegisterPasswordError(passwordError);
      return;
    }
    setRegisterPasswordError('');

    setError('');
    setLoading(true);

    try {
      const response = await authAPI.sendOTP(registerData.phone, 'registration');
      if (response.data) {
        setOtp('');
        setShowOTPVerification(true);
        setSuccess(`OTP sent to ${registerData.phone}.`);
        startOtpTimer();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to send OTP. Please try again in a moment.'));
    }

    setLoading(false);
  };

  const verifyOTP = async () => {
    const cleanOtp = otp.replace(/\D/g, '');
    if (otpSecondsRemaining === 0) {
      setError('OTP expired. Please request a new OTP.');
      return;
    }
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const response = await authAPI.verifyOTP(registerData.phone, cleanOtp, 'registration');
      if (response.data.verified) {
        if (otpTimerRef.current) {
          clearInterval(otpTimerRef.current);
          otpTimerRef.current = null;
        }
        setOtpSecondsRemaining(0);
        setSuccess('Phone verified! Completing registration...');
        handleRegistration();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid OTP. Please try again.'));
      setLoading(false);
    }
  };

  const handleRegistration = async () => {
    const result = await register(registerData);
    
    if (result.success) {
      const userRole = result.user.role;
      if (userRole === 'guest') {
        const pendingProp = sessionStorage.getItem('pending_wishlist_property');
        if (pendingProp) {
          try {
            const currentWishlist = JSON.parse(localStorage.getItem('guest_wishlist')) || [];
            if (!currentWishlist.includes(pendingProp)) {
              currentWishlist.push(pendingProp);
              localStorage.setItem('guest_wishlist', JSON.stringify(currentWishlist));
            }
          } catch (e) {
            console.error('Failed to restore pending wishlist', e);
          }
          sessionStorage.removeItem('pending_wishlist_property');
        }
      }
      if (userRole === 'host') {
        navigate(requestedNext.startsWith('/host/') ? requestedNext : '/host/dashboard');
      } else if (userRole === 'broker') {
        navigate('/broker/dashboard');
      } else {
        navigate(getGuestPostAuthPath());
      }
    } else {
      setError(result.error);
    }
    
    setLoading(false);
  };

  return (
    <div className="w-full h-full flex items-end justify-center p-0 select-none selection:bg-terracotta selection:text-white md:items-center md:p-4">
      <SEO
        title={isAdminLogin ? "Admin Sign In" : (isLogin ? "Sign In" : "Register")}
        robots="noindex,nofollow"
      />

      {/* StayVista style Modal Box (Fixed height to prevent page scrolling) */}
      <div className={`relative z-10 flex w-full overflow-hidden border border-gray-150 bg-white shadow-2xl max-md:max-h-[92vh] max-md:rounded-b-none max-md:rounded-t-[28px] max-md:border-x-0 max-md:border-b-0 md:max-h-[92vh] md:rounded-3xl ${isLogin ? 'max-w-[780px] md:h-[560px]' : 'max-w-[820px] md:h-[660px]'}`}>
        
        {/* Close Button */}
        <button
          onClick={() => navigate('/')}
          className="absolute top-4 right-4 text-gray-400 hover:text-charcoal p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition z-50 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left Side: Visual Card Overlay (45% Width, Hidden on Mobile) */}
        <div className="hidden md:block md:w-[42%] p-3 h-full">
          <div className="relative w-full h-full rounded-2xl overflow-hidden shadow-sm">
            <img
              src="/assets/auth/auth-forest.jpg"
              alt="X-Space360 Villa"
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/* Linear overlay */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-black/65 z-10" />
            
            {/* Overlay Text Content */}
            <div className="relative z-20 h-full p-6 flex flex-col justify-between text-white text-center">
              {/* Top White Logo */}
              <div className="flex justify-center">
                <img src="/logo.png" alt="Logo" className="h-8 w-auto object-contain logo-white" />
              </div>

              {/* Middle Text and Pill Badge */}
              <div className="mb-6 flex flex-col items-center">
                {!isLogin && registerData.role === 'host' ? (
                  <>
                    <h4 className="text-white text-[22px] md:text-[24px] font-light leading-snug mb-3 tracking-normal drop-shadow-sm">
                      List Your Property.<br />Maximize Your Earnings
                    </h4>
                    <p className="text-white text-[12px] font-normal max-w-[260px] mb-4 drop-shadow-sm leading-relaxed">
                      Partner with X-Space360 to host guests, manage bookings, and earn maximum revenue.
                    </p>
                    <div className="border border-dashed border-white/80 bg-white/10 backdrop-blur-sm rounded-lg px-4 py-1.5 text-[12px] font-medium tracking-normal text-white drop-shadow-sm">
                      Zero Listing Fee · Premium Hosts
                    </div>
                  </>
                ) : (
                  <>
                    <h4 className="text-white text-[22px] md:text-[24px] font-light leading-snug mb-3 tracking-normal drop-shadow-sm">
                      Book a Room.<br />Enjoy A Villa Getaway
                    </h4>
                    <p className="text-white text-[12px] font-normal max-w-[260px] mb-4 drop-shadow-sm leading-relaxed">
                      Enjoy the luxury, comfort, and privacy of premium spaces across India.
                    </p>
                    <div className="border border-dashed border-white/80 bg-white/10 backdrop-blur-sm rounded-lg px-4 py-1.5 text-[12px] font-medium tracking-normal text-white drop-shadow-sm">
                      Rooms Starting at ₹2,000*
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Form Content (58% Width) */}
        <div className="relative flex w-full flex-col justify-between overflow-y-auto p-5 no-scrollbar max-md:max-h-[92vh] md:h-full md:w-[58%] md:p-7">

          {/* Phones: welcome title and offer banner, like a bottom-sheet login */}
          <div className="md:hidden">
            <h3 className="mb-3 whitespace-nowrap px-8 text-center font-sans text-[20px] font-medium leading-tight text-charcoal">
              {isMdLogin ? 'MD Executive Sign In' : isAdminLogin ? 'Admin Sign In' : 'Welcome to X-Space360'}
            </h3>
            <div className="relative mb-4 h-[128px] overflow-hidden rounded-2xl">
              <img src="/assets/auth/auth-forest.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/55" />
              <div className="relative z-10 flex h-full flex-col items-center justify-center gap-1.5 px-5 text-center text-white">
                <p className="font-sans text-[17px] font-extrabold leading-tight tracking-tight drop-shadow-sm">
                  {!isLogin && registerData.role === 'host' ? <>List Your Property.<br />Maximize Your Earnings</> : <>Book a Room.<br />Enjoy A Villa Getaway</>}
                </p>
                <p className="text-[10px] font-semibold leading-snug drop-shadow-sm">
                  {!isLogin && registerData.role === 'host' ? 'Host guests and earn maximum revenue.' : 'Enjoy the luxury, comfort and privacy of premium spaces across India.'}
                </p>
                <span className="rounded-md border border-dashed border-white/80 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-sm">
                  {!isLogin && registerData.role === 'host' ? 'Zero Listing Fee · Premium Hosts' : 'Rooms Starting at ₹2,000*'}
                </span>
              </div>
            </div>
          </div>

          {/* Top Header Section */}
          <div className="w-full">
            {/* Title / Subtext */}
            <div className="mb-3 md:mb-4">
              <span className="mb-1 block text-[14px] font-normal text-charcoal max-md:text-[17px]">
                {isMdLogin ? "Managing Director" : isAdminLogin ? "Admin Console" : "Login/Signup"}
              </span>
              <h3 className="hidden font-sans font-semibold text-2xl md:block md:text-[22px] text-gray-900 tracking-tight leading-snug">
                {isMdLogin ? "MD Executive Sign In" : isAdminLogin ? "Admin Sign In" : "Welcome to X-Space360"}
              </h3>
            </div>

            {/* Error/Success Alert Box */}
            {error && (
              <div className="bg-red-50 border-l-3 border-terracotta p-2.5 rounded-lg mb-4 text-xs font-semibold text-charcoal leading-tight animate-shake flex items-center justify-between">
                <span>{error}</span>
                <button onClick={() => setError('')} className="text-terracotta hover:scale-110 ml-2 font-bold">×</button>
              </div>
            )}
            {success && (
              <div className="bg-sage/10 border-l-3 border-sage-dark p-2.5 rounded-lg mb-4 text-xs font-semibold text-charcoal leading-tight flex items-center justify-between">
                <span>{success}</span>
                <button onClick={() => setSuccess('')} className="text-sage-dark hover:scale-110 ml-2 font-bold">×</button>
              </div>
            )}

            {/* Toggle switch for login vs register */}
            {isLogin ? (
              // SIGN IN FORM
              <form onSubmit={handleLogin} className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-[13px] font-medium text-gray-600 ml-0.5">Email Address</label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg px-4 py-2.5 text-[15px] transition-all outline-none font-normal placeholder:text-gray-400"
                    placeholder="email@example.com"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center px-0.5">
                    <label className="block text-[13px] font-medium text-gray-600">Password</label>
                    <button
                      type="button"
                      onClick={() => navigate(`/forgot-password?login=${encodeURIComponent(isMdLogin ? '/md/login' : isAdminLogin ? '/admin/login' : '/login')}`)}
                      className="text-[13px] font-medium text-[#2563eb] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      type={showLoginPassword ? 'text' : 'password'}
                      value={loginData.password}
                      onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                      className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg pl-4 pr-10 py-2.5 text-[15px] transition-all outline-none font-normal placeholder:text-gray-400"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-charcoal"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] font-medium text-gray-600">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 accent-[#1b1924]"
                  />
                  Remember me
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="bg-[#1b1924] hover:bg-[#272433] text-white text-[15px] font-semibold py-3 rounded-lg w-full transition-colors cursor-pointer text-center tracking-wide mt-1"
                >
                  {loading ? 'Continuing...' : 'Continue'}
                </button>

                {!isAdminLogin && (
                  <>
                    <div className="flex items-center gap-3 my-1">
                      <div className="h-px flex-1 bg-gray-150" />
                      <span className="text-[12px] font-medium text-gray-400">or</span>
                      <div className="h-px flex-1 bg-gray-150" />
                    </div>

                    <button
                      type="button"
                      onClick={handleGoldenRichSso}
                      className="w-full py-3 rounded-lg border border-gray-300 bg-white text-charcoal font-medium text-[14px] hover:border-charcoal hover:bg-gray-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Login with GRP
                    </button>

                    <div className="mt-3 text-center text-[14px] font-normal text-gray-700">
                      Don't have an account?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setIsLogin(false);
                          setError('');
                          setSuccess('');
                          setRegisterPasswordError('');
                          resetOtpFlow();
                        }}
                        className="text-blue-600 hover:underline font-extrabold cursor-pointer ml-1 text-sm"
                      >
                        Sign Up
                      </button>
                    </div>
                  </>
                )}
              </form>
            ) : (
              // REGISTER / SIGN UP FORM
              <div className="space-y-5">
                {!showOTPVerification ? (
                  <div className="space-y-4">
                    {/* Role selector Guest/Host pills */}
                    <div className="flex justify-between items-center bg-gray-50 p-1.5 rounded-xl border border-gray-150 max-w-[240px] mx-auto mb-4">
                      <button
                        type="button"
                        onClick={() => handleRoleChange('guest')}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition ${
                          registerData.role === 'guest' ? 'bg-[#1b1924] text-white shadow-sm' : 'text-gray-400'
                        }`}
                      >
                        Guest
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoleChange('host')}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition ${
                          registerData.role === 'host' ? 'bg-[#1b1924] text-white shadow-sm' : 'text-gray-400'
                        }`}
                      >
                        Host
                      </button>
                    </div>
 
                    {/* Spacious Responsive Grid Layout */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                      <div className="space-y-1">
                        <label className="block text-[13px] font-medium text-gray-600 ml-0.5">Full Name</label>
                        <input
                          id="register-full-name"
                          type="text"
                          value={registerData.full_name}
                          onChange={(e) => setRegisterData({ ...registerData, full_name: e.target.value })}
                          className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg px-4 py-3 text-[15px] font-normal outline-none placeholder:text-gray-400"
                          placeholder="Full Name"
                          required
                          autoComplete="name"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[13px] font-medium text-gray-600 ml-0.5">Phone Number</label>
                        <input
                          id="register-phone"
                          type="tel"
                          value={registerData.phone}
                          onChange={(e) => setRegisterData({ ...registerData, phone: e.target.value })}
                          className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg px-4 py-3 text-[15px] font-normal outline-none placeholder:text-gray-400"
                          placeholder="Phone"
                          required
                          autoComplete="tel"
                        />
                      </div>
 
                      <div className="space-y-1">
                        <label className="block text-[13px] font-medium text-gray-600 ml-0.5">Email</label>
                        <input
                          id="register-email"
                          type="email"
                          value={registerData.email}
                          onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                          className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg px-4 py-3 text-[15px] font-normal outline-none placeholder:text-gray-400"
                          placeholder="Email"
                          required
                          autoComplete="email"
                        />
                      </div>
 
                      <div className="space-y-1 relative" ref={cityFieldRef}>
                        <label className="block text-[13px] font-medium text-gray-600 ml-0.5">City</label>
                        <input
                          id="register-city"
                          type="text"
                          value={registerData.city}
                          onFocus={() => setCityDropdownOpen(true)}
                          onChange={(e) => {
                            setRegisterData({ ...registerData, city: e.target.value });
                            setCityDropdownOpen(true);
                          }}
                          className="w-full border border-gray-300 focus:border-charcoal focus:ring-0 rounded-lg px-4 py-3 text-[15px] font-normal outline-none placeholder:text-gray-400"
                          placeholder="Search city"
                          required
                          autoComplete="address-level2"
                        />
                        {cityDropdownOpen && (
                          <div className="absolute left-0 right-0 top-full mt-1 z-[9999] max-h-32 overflow-y-auto bg-white border border-gray-150 rounded-xl shadow-lg">
                            {filteredCities.map(city => (
                              <button
                                key={city}
                                type="button"
                                onClick={() => {
                                  setRegisterData({ ...registerData, city });
                                  setCityDropdownOpen(false);
                                }}
                                className="w-full text-left px-4 py-2.5 text-xs font-bold hover:bg-gray-55"
                              >
                                {city}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1 text-left md:col-span-2">
                        <label className="block text-[13px] font-medium text-gray-600 ml-0.5">Set New Password</label>
                        <div className="relative">
                          <input
                            id="register-password"
                            type={showRegisterPassword ? 'text' : 'password'}
                            value={registerData.password}
                            onChange={(e) => {
                              const val = e.target.value.replace(/\s/g, '').slice(0, 32);
                              setRegisterData({
                                ...registerData,
                                password: val
                              });
                              if (val === '') {
                                setRegisterPasswordError('');
                              } else {
                                setRegisterPasswordError(getPasswordError(val));
                              }
                            }}
                            className="w-full border border-gray-200 focus:border-charcoal focus:ring-0 rounded-xl pl-4 pr-10 py-3 text-sm font-medium outline-none"
                            placeholder="Set your new password"
                            required
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegisterPassword(v => !v)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                          >
                            {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {registerPasswordError && (
                          <p className="text-xs font-semibold text-red-500 mt-1 animate-shake">
                            {registerPasswordError}
                          </p>
                        )}
                      </div>
                    </div>
 
                    {/* Broker/RM and telecaller dropdowns for Host role */}
                    {registerData.role === 'host' && (
                      <div className="grid grid-cols-1 gap-3 text-left animate-fade-in">
                        <AssignmentSearchSelect
                          codeKey="lg_code"
                          emptyLabel="No broker or RM code found"
                          label="RM / Broker Code"
                          onChange={(code) => setRegisterData({ ...registerData, lg_code: code, employee_code: '' })}
                          options={availableBrokers}
                          placeholder="Select RM / Broker"
                          value={registerData.lg_code}
                        />
                        <AssignmentSearchSelect
                          codeKey={hostSecondaryCopy.codeKey}
                          emptyLabel={hostSecondaryCopy.emptyLabel}
                          label={hostSecondaryCopy.label}
                          onChange={(code) => setRegisterData({ ...registerData, employee_code: code })}
                          options={hostSecondaryOptions}
                          placeholder={hostSecondaryCopy.placeholder}
                          value={registerData.employee_code}
                        />
                      </div>
                    )}
 
                    {/* Legal Checkbox */}
                    <div className="flex items-start space-x-2.5 pt-1.5">
                      <input
                        id="register-terms"
                        type="checkbox"
                        checked={registerData.terms_accepted}
                        onChange={(e) => setRegisterData({ ...registerData, terms_accepted: e.target.checked })}
                        className="mt-0.5 w-4 h-4 text-terracotta border-gray-200 focus:ring-0 cursor-pointer rounded"
                        required
                      />
                      <label className="text-xs text-charcoal-muted font-semibold leading-tight cursor-pointer">
                        I accept the <LegalLinks className="inline text-terracotta" context={registerData.role === 'host' ? 'host_registration' : 'guest_registration'} />.
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={sendOTP}
                      disabled={loading}
                      className="bg-[#1b1924] hover:bg-[#272433] text-white text-xs font-semibold py-2.5 rounded-lg w-full transition-colors cursor-pointer tracking-wider mt-2"
                    >
                      {loading ? 'Continuing...' : 'Continue'}
                    </button>

                    <div className="mt-4 text-center text-xs font-semibold text-gray-500">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setIsLogin(true);
                          setError('');
                          setSuccess('');
                          setRegisterPasswordError('');
                          resetOtpFlow();
                        }}
                        className="text-blue-600 hover:underline font-extrabold cursor-pointer ml-1 text-xs"
                      >
                        Log In
                      </button>
                    </div>
                  </div>
                ) : (
                  // OTP VERIFICATION STEP
                  <div className="space-y-4 text-center animate-fade-in pt-4">
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 bg-terracotta/10 rounded-xl flex items-center justify-center mb-2 border border-terracotta/20">
                        <ShieldCheck className="w-6 h-6 text-terracotta" />
                      </div>
                      <h4 className="text-lg font-bold tracking-tight text-charcoal">Enter OTP</h4>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-center gap-1.5">
                        {Array.from({ length: 6 }).map((_, index) => (
                          <input
                            key={index}
                            ref={(element) => { otpInputRefs.current[index] = element; }}
                            type="text"
                            inputMode="numeric"
                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                            value={otpDigits[index] || ''}
                            onChange={(e) => handleOtpBoxChange(index, e.target.value)}
                            onKeyDown={(e) => handleOtpBoxKeyDown(index, e)}
                            onFocus={(e) => e.target.select()}
                            className="w-8 h-10 text-center text-base font-black bg-white rounded-lg border border-gray-200 focus:border-charcoal focus:ring-0 outline-none text-charcoal"
                            maxLength={6}
                          />
                        ))}
                      </div>
                      {otpSecondsRemaining > 0 ? (
                        <p className="text-[12px] font-medium text-gray-400">
                          OTP valid for {otpTimerLabel}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={sendOTP}
                          disabled={loading}
                          className="text-[9px] font-bold text-terracotta uppercase tracking-wider hover:underline"
                        >
                          Resend OTP
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <button
                        onClick={verifyOTP}
                        disabled={loading}
                        className="bg-[#1b1924] hover:bg-[#272433] text-white text-xs font-semibold py-2.5 rounded-lg w-full transition-colors cursor-pointer tracking-wider"
                      >
                        {loading ? 'Verifying...' : 'Submit'}
                      </button>

                      <button
                        onClick={resetOtpFlow}
                        disabled={loading}
                        className="text-[9px] font-bold text-charcoal-muted uppercase hover:text-terracotta block mx-auto underline"
                      >
                        Change Phone
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Footer Notice (Only for Login) */}
          {isLogin && (
            <div className="w-full pt-2 text-center">
              <p className="text-[12px] font-normal leading-snug text-charcoal">
                By signing up, you agree to<br />
                our <LegalLinks className="inline" linkClassName="text-[#2563eb] font-normal" context="general" />.
              </p>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};

export default AuthPage;
