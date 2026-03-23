import React, { useState, useEffect, useRef } from 'react';
import { 
  Scale, 
  Users, 
  Briefcase, 
  Clock, 
  Mic, 
  MicOff, 
  Plus, 
  Search, 
  ChevronRight, 
  FileText, 
  Bell, 
  Settings, 
  LogOut,
  User as UserIcon,
  Filter,
  Calendar,
  Send,
  CheckCircle2,
  AlertCircle,
  Menu,
  Gavel,
  ShieldCheck,
  Lock,
  Download,
  FileDown,
  MessageSquare,
  Paperclip,
  Upload,
  ExternalLink,
  X,
  Mail,
  WifiOff,
  Database,
  Archive,
  Shield,
  Zap,
  FileBox
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { motion, AnimatePresence } from 'motion/react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  orderBy,
  doc,
  getDoc,
  setDoc,
  collectionGroup
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { UserProfile, Case, CaseEvent, EventType, Hearing, Template } from './types';
import { processLegalEvent, parseCalendarEvent } from './services/geminiService';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths,
  parseISO
} from 'date-fns';
import { fr } from 'date-fns/locale';

// --- Components ---

const Button = ({ children, onClick, variant = 'primary', className = '', disabled = false, icon: Icon, type = 'button' }: any) => {
  const variants = {
    primary: 'bg-[#c5a059] hover:bg-[#b38f4a] text-white',
    secondary: 'bg-[#1a1a2e] hover:bg-[#2a2a4e] text-white',
    outline: 'border-2 border-[#c5a059] text-[#c5a059] hover:bg-[#c5a059] hover:text-white',
    ghost: 'text-gray-600 hover:bg-gray-100'
  };

  return (
    <button 
      type={type}
      onClick={onClick} 
      disabled={disabled}
      className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${variants[variant as keyof typeof variants]} ${className}`}
    >
      {Icon && <Icon size={18} />}
      {children}
    </button>
  );
};

const Card = ({ children, className = "" }: any) => (
  <div className={`bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden ${className}`}>
    {children}
  </div>
);

const Badge = ({ children, variant = 'info', className = '' }: { children: React.ReactNode, variant?: 'info' | 'success' | 'warning' | 'outline', className?: string }) => {
  const styles = {
    info: 'bg-blue-50 text-blue-600 border-blue-100',
    success: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    warning: 'bg-amber-50 text-amber-600 border-amber-100',
    outline: 'bg-transparent text-gray-500 border-gray-200'
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest border ${styles[variant]} ${className}`}>
      {children}
    </span>
  );
};

// --- Main App ---

const BackgroundPattern = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 opacity-[0.03]">
    <div className="absolute top-[10%] left-[5%] rotate-12">
      <Scale size={200} />
    </div>
    <div className="absolute top-[40%] right-[10%] -rotate-12">
      <Gavel size={180} />
    </div>
    <div className="absolute bottom-[20%] left-[15%] rotate-45">
      <Briefcase size={150} />
    </div>
    <div className="absolute top-[70%] right-[20%] rotate-[30deg]">
      <Scale size={220} />
    </div>
    <div className="absolute top-[15%] right-[30%] -rotate-45">
      <FileText size={120} />
    </div>
    <div className="absolute bottom-[10%] right-[5%] rotate-12">
      <Gavel size={160} />
    </div>
    <div className="absolute top-[50%] left-[30%] -rotate-12">
      <Scale size={140} />
    </div>
  </div>
);

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dictation');
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [events, setEvents] = useState<CaseEvent[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [docToRequest, setDocToRequest] = useState('');
  const [showRequestInput, setShowRequestInput] = useState(false);
  const [totalEventsCount, setTotalEventsCount] = useState(0);
  const [dictationMode, setDictationMode] = useState<'audio' | 'text'>('audio');
  const [isRecording, setIsRecording] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showNewCaseModal, setShowNewCaseModal] = useState(false);
  const [showProfileEditModal, setShowProfileEditModal] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(!navigator.onLine);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [showNewTemplateModal, setShowNewTemplateModal] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        const docRef = doc(db, 'users', u.uid);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        } else {
          // Create default profile for new user
          const newProfile: UserProfile = {
            uid: u.uid,
            email: u.email || '',
            displayName: u.displayName || 'Utilisateur',
            role: 'lawyer', // Default to lawyer for this demo
            photoURL: u.photoURL || undefined,
            createdAt: new Date().toISOString()
          };
          await setDoc(docRef, newProfile);
          setProfile(newProfile);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    if (!profile) return;

    const casesQuery = profile.role === 'lawyer' 
      ? query(collection(db, 'cases'), where('lawyerId', '==', profile.uid), orderBy('createdAt', 'desc'))
      : query(collection(db, 'cases'), where('clientId', 'in', [profile.uid, profile.email]), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(casesQuery, (snapshot) => {
      const casesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Case));
      setCases(casesData);
    });

    return unsubscribe;
  }, [profile]);

  useEffect(() => {
    if (!profile) return;

    // Use collectionGroup to count all events created by this lawyer across all cases
    const totalEventsQuery = query(
      collectionGroup(db, 'events'),
      where('createdBy', '==', profile.uid)
    );
    
    const unsubscribe = onSnapshot(totalEventsQuery, (snapshot) => {
      setTotalEventsCount(snapshot.size);
    });

    return unsubscribe;
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.role !== 'lawyer') return;

    const templatesQuery = query(
      collection(db, 'templates'),
      where('lawyerId', '==', profile.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(templatesQuery, (snapshot) => {
      const templatesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Template));
      setTemplates(templatesData);
    });

    return unsubscribe;
  }, [profile]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineMode(false);
      setToast({ message: "Connexion rétablie", type: 'success' });
    };
    const handleOffline = () => {
      setIsOfflineMode(true);
      setToast({ message: "Mode Hors-Ligne activé (Tribunal)", type: 'error' });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!selectedCase) {
      setEvents([]);
      return;
    }

    const eventsQuery = query(
      collection(db, `cases/${selectedCase.id}/events`), 
      orderBy('date', 'desc')
    );

    const unsubscribe = onSnapshot(eventsQuery, (snapshot) => {
      const eventsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CaseEvent));
      setEvents(eventsData);
    });

    return unsubscribe;
  }, [selectedCase]);

  useEffect(() => {
    if (!selectedCase) {
      setDocuments([]);
      return;
    }

    const docsQuery = query(
      collection(db, `cases/${selectedCase.id}/documents`), 
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(docsQuery, (snapshot) => {
      const docsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setDocuments(docsData);
    });

    return unsubscribe;
  }, [selectedCase]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCase || !profile) return;

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = reader.result as string;
      try {
        await addDoc(collection(db, `cases/${selectedCase.id}/documents`), {
          name: file.name,
          type: file.type,
          size: file.size,
          data: base64String,
          createdBy: profile.uid,
          createdAt: serverTimestamp()
        });
        setToast({ message: "Document ajouté au dossier", type: 'success' });
      } catch (error) {
        console.error("Upload failed", error);
        setToast({ message: "Erreur lors de l'ajout du document", type: 'error' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRequestDocument = () => {
    if (!selectedCase || !profile) return;
    const lawyerName = profile.displayName || 'votre avocat';
    const docName = docToRequest.trim() ? docToRequest.trim() : "une pièce";
    const message = `WiLex - Collecte de Pièces\n\nBonjour, Maître ${lawyerName} sollicite l'ajout de la pièce suivante à votre dossier ${selectedCase.title} :\n\n- ${docName}\n\nVous pouvez lui transmettre le document via ce lien sécurisé ou directement par retour de message.\n\nLien: ${window.location.origin}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
    setShowRequestInput(false);
    setDocToRequest('');
  };

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    
    setIsAuthLoading(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        // Initialize profile for new user
        await setDoc(doc(db, 'users', userCredential.user.uid), {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
          displayName: email.split('@')[0],
          photoURL: `https://ui-avatars.com/api/?name=${email.split('@')[0]}&background=c5a059&color=fff`,
          createdAt: serverTimestamp()
        });
      }
    } catch (error: any) {
      console.error("Auth error", error);
      let message = "Une erreur est survenue.";
      if (error.code === 'auth/user-not-found') message = "Utilisateur non trouvé.";
      if (error.code === 'auth/wrong-password') message = "Mot de passe incorrect.";
      if (error.code === 'auth/email-already-in-use') message = "Cet email est déjà utilisé.";
      if (error.code === 'auth/weak-password') message = "Le mot de passe est trop court.";
      setToast({ message, type: 'error' });
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = () => signOut(auth);

  const startRecording = () => {
    if (!('webkitSpeechRecognition' in window)) {
      setToast({ message: "La reconnaissance vocale n'est pas supportée par votre navigateur.", type: 'error' });
      return;
    }

    const SpeechRecognition = (window as any).webkitSpeechRecognition;
    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.continuous = true;
    recognitionRef.current.interimResults = true;
    recognitionRef.current.lang = 'fr-FR';

    recognitionRef.current.onresult = (event: any) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          setTranscription(prev => prev + event.results[i][0].transcript + ' ');
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
    };

    recognitionRef.current.start();
    setIsRecording(true);
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleProcessTranscription = async () => {
    if (!selectedCase || !transcription) return;
    
    setIsProcessing(true);
    try {
      const reports = await processLegalEvent(transcription);
      
      await addDoc(collection(db, `cases/${selectedCase.id}/events`), {
        caseId: selectedCase.id,
        type: 'note',
        date: new Date().toISOString(),
        rawTranscription: transcription,
        reportTechnical: reports.technical,
        reportClient: reports.client,
        createdBy: profile?.uid,
        createdAt: serverTimestamp()
      });

      setTranscription('');
      setToast({ message: "Note traitée et partagée !", type: 'success' });
      setActiveTab('cases');
    } catch (error) {
      console.error("Processing failed", error);
      setToast({ message: "Erreur lors du traitement.", type: 'error' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExportPDF = () => {
    if (!selectedCase) return;
    
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header
    doc.setFontSize(22);
    doc.setTextColor(26, 26, 46); // #1a1a2e
    doc.text("WiLex - Rapport de Dossier", 14, 20);
    
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Généré le: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 14, 28);
    
    // Case Info
    doc.setDrawColor(197, 160, 89); // #c5a059
    doc.setLineWidth(0.5);
    doc.line(14, 32, pageWidth - 14, 32);
    
    doc.setFontSize(16);
    doc.setTextColor(26, 26, 46);
    doc.text(selectedCase.title, 14, 42);
    
    doc.setFontSize(11);
    doc.setTextColor(80, 80, 80);
    doc.text(`Référence: ${selectedCase.reference}`, 14, 48);
    doc.text(`Juridiction: ${selectedCase.jurisdiction}`, 14, 54);
    doc.text(`Statut: ${selectedCase.status === 'open' ? 'En cours' : 'Clôturé'}`, 14, 60);
    
    // Notes
    doc.setFontSize(14);
    doc.setTextColor(26, 26, 46);
    doc.text("Notes et Comptes-rendus", 14, 75);
    
    let currentY = 82;
    
    events.forEach((event, index) => {
      if (currentY > 250) {
        doc.addPage();
        currentY = 20;
      }
      
      doc.setFontSize(10);
      doc.setTextColor(197, 160, 89);
      doc.text(`${format(new Date(event.date), 'dd/MM/yyyy HH:mm')} - ${event.type.toUpperCase()}`, 14, currentY);
      currentY += 6;
      
      doc.setFontSize(11);
      doc.setTextColor(26, 26, 46);
      doc.setFont("helvetica", "bold");
      doc.text("Rapport Technique:", 14, currentY);
      currentY += 6;
      
      doc.setFont("helvetica", "normal");
      doc.setTextColor(60, 60, 60);
      const technicalLines = doc.splitTextToSize(event.reportTechnical, pageWidth - 28);
      doc.text(technicalLines, 14, currentY);
      currentY += (technicalLines.length * 5) + 5;
      
      if (currentY > 250) {
        doc.addPage();
        currentY = 20;
      }
      
      doc.setFont("helvetica", "bold");
      doc.setTextColor(26, 26, 46);
      doc.text("Rapport Client:", 14, currentY);
      currentY += 6;
      
      doc.setFont("helvetica", "normal");
      doc.setTextColor(60, 60, 60);
      const clientLines = doc.splitTextToSize(event.reportClient, pageWidth - 28);
      doc.text(clientLines, 14, currentY);
      currentY += (clientLines.length * 5) + 10;
      
      doc.setDrawColor(230, 230, 230);
      doc.line(14, currentY - 5, pageWidth - 14, currentY - 5);
    });
    
    doc.save(`WiLex_${selectedCase.reference}_${format(new Date(), 'yyyyMMdd')}.pdf`);
    setToast({ message: "PDF exporté avec succès !", type: 'success' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f2ed] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#c5a059]"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f5f2ed] flex flex-col items-center justify-center p-6 relative overflow-hidden">
        <BackgroundPattern />
        
        {/* Decorative elements */}
        <div className="absolute top-[-10%] right-[-5%] w-96 h-96 bg-[#c5a059]/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-[-10%] left-[-5%] w-96 h-96 bg-[#1a1a2e]/5 rounded-full blur-3xl" />

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="max-w-2xl w-full text-center space-y-12 z-10"
        >
          <div className="flex flex-col items-center space-y-6">
            <motion.div 
              initial={{ scale: 0.8, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 100 }}
              className="bg-[#1a1a2e] p-6 rounded-[2.5rem] shadow-2xl border-4 border-white/20 relative group"
            >
              <Scale size={80} className="text-[#c5a059] group-hover:scale-110 transition-transform duration-500" />
              <div className="absolute -bottom-2 -right-2 bg-[#c5a059] p-2 rounded-full shadow-lg">
                <ShieldCheck size={20} className="text-white" />
              </div>
            </motion.div>
            
            <div className="space-y-4">
              <h1 className="text-6xl font-serif font-bold text-[#1a1a2e] tracking-tight">
                WiLex
              </h1>
              <div className="h-1 w-24 bg-[#c5a059] mx-auto rounded-full" />
              <p className="text-xl text-gray-600 max-w-lg mx-auto leading-relaxed font-medium">
                L'automatisation intelligente pour une <span className="text-[#1a1a2e] font-bold">diligence exemplaire</span> envers vos clients.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-left">
            {[
              { icon: Mic, title: "Dictée Vocale", desc: "Transcription instantanée de vos audiences." },
              { icon: FileText, title: "Rapports Auto", desc: "Comptes-rendus structurés pour vos clients." },
              { icon: CheckCircle2, title: "Diligence Client", desc: "Réactivité accrue et suivi irréprochable." },
              { icon: ShieldCheck, title: "Sécurisé", desc: "Conformité RGPD & Normes OHADA." }
            ].map((feature, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + (i * 0.1) }}
                className="bg-white/40 backdrop-blur-sm p-4 rounded-2xl border border-white/60 shadow-sm"
              >
                <feature.icon size={20} className="text-[#c5a059] mb-2" />
                <h3 className="text-sm font-bold text-[#1a1a2e]">{feature.title}</h3>
                <p className="text-[11px] text-gray-500">{feature.desc}</p>
              </motion.div>
            ))}
          </div>

          <div className="bg-[#1a1a2e]/5 p-6 rounded-3xl border border-[#c5a059]/20">
            <p className="text-sm text-[#1a1a2e] italic leading-relaxed">
              "WiLex résout le défi de la <span className="font-bold">diligence</span> en automatisant la production de rapports clients. 
              Ne laissez plus vos clients attendre : transformez vos audiences en comptes-rendus structurés en quelques secondes."
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
            <div className="space-y-4">
              <h3 className="text-xl font-serif font-bold text-[#1a1a2e] flex items-center gap-2">
                <Gavel className="text-[#c5a059]" size={24} />
                L'Innovation OHADA
              </h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                WiLex est la première LegalTech conçue spécifiquement pour les avocats de l'espace OHADA. 
                Nous comprenons vos procédures et vos exigences de diligence.
              </p>
            </div>
            <div className="space-y-4">
              <h3 className="text-xl font-serif font-bold text-[#1a1a2e] flex items-center gap-2">
                <ShieldCheck className="text-[#c5a059]" size={24} />
                Leapfrogging Juridique
              </h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                Adoptez une technologie de pointe. WiLex vous permet de rivaliser avec les plus grands cabinets mondiaux 
                grâce à une solution accessible et adaptée au marché africain.
              </p>
            </div>
          </div>

          <Card className="p-10 shadow-2xl border-white/50 bg-white/80 backdrop-blur-xl relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#c5a059] to-transparent opacity-50" />
            
              <div className="space-y-8 relative">
                <div className="space-y-2">
                  <h2 className="text-2xl font-serif font-bold text-[#1a1a2e]">
                    {authMode === 'login' ? 'Connexion Sécurisée' : 'Inscription Cabinet'}
                  </h2>
                  <p className="text-sm text-gray-500 italic">
                    {authMode === 'login' 
                      ? 'Accédez à votre espace juridique WiLex.' 
                      : 'Rejoignez la révolution LegalTech OHADA.'}
                  </p>
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-4">
                  <div className="space-y-3">
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input 
                        type="email" 
                        placeholder="Email professionnel" 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input 
                        type="password" 
                        placeholder="Mot de passe" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                  </div>

                  <Button 
                    type="submit"
                    className="w-full py-4 text-sm font-bold shadow-lg h-auto" 
                    disabled={isAuthLoading}
                  >
                    {isAuthLoading ? 'Chargement...' : (authMode === 'login' ? 'Se connecter' : 'Créer mon compte')}
                  </Button>

                  <div className="relative py-2">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-200"></div>
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-widest">
                      <span className="bg-white px-2 text-gray-400">Ou continuer avec</span>
                    </div>
                  </div>

                  <Button 
                    type="button"
                    variant="outline"
                    onClick={handleLogin} 
                    className="w-full py-3 text-xs border-gray-200 hover:bg-gray-50 transition-all h-auto" 
                    icon={UserIcon}
                  >
                    Google
                  </Button>

                  <p className="text-center text-xs text-gray-500">
                    {authMode === 'login' ? "Pas encore de compte ?" : "Déjà inscrit ?"}
                    <button 
                      type="button"
                      onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                      className="ml-1 text-[#c5a059] font-bold hover:underline"
                    >
                      {authMode === 'login' ? "S'inscrire" : "Se connecter"}
                    </button>
                  </p>
                </form>
                
                <div className="flex items-center justify-center gap-4 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                  <span className="flex items-center gap-1"><ShieldCheck size={12} /> Chiffrement AES-256</span>
                  <span className="w-1 h-1 bg-gray-300 rounded-full" />
                  <span className="flex items-center gap-1"><Lock size={12} /> Accès Restreint</span>
                </div>
              </div>
          </Card>

          <footer className="pt-8 border-t border-gray-200/50 flex flex-col items-center gap-4">
            <div className="flex gap-6 opacity-40 grayscale hover:grayscale-0 transition-all duration-500">
              <img src="https://picsum.photos/seed/legal1/100/40" alt="Partner" className="h-6 object-contain" referrerPolicy="no-referrer" />
              <img src="https://picsum.photos/seed/legal2/100/40" alt="Partner" className="h-6 object-contain" referrerPolicy="no-referrer" />
              <img src="https://picsum.photos/seed/legal3/100/40" alt="Partner" className="h-6 object-contain" referrerPolicy="no-referrer" />
            </div>
            <p className="text-[10px] text-gray-400 font-medium tracking-wide">
              WiLex v2.1 • Plateforme de Gestion Juridique • Dakar, Sénégal
            </p>
          </footer>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f2ed] flex flex-col relative">
      <BackgroundPattern />
      {/* Header */}
      <header className="bg-[#1a1a2e] text-white p-4 flex justify-between items-center shadow-lg sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <Scale className="text-[#c5a059]" size={24} />
          <span className="text-xl font-serif font-bold tracking-tight">WiLex</span>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => {
              setIsOfflineMode(!isOfflineMode);
              setToast({ 
                message: !isOfflineMode ? "Mode Hors-Ligne activé (Tribunal)" : "Mode En-Ligne activé", 
                type: !isOfflineMode ? 'error' : 'success' 
              });
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all ${isOfflineMode ? 'bg-red-500/20 text-red-400 border border-red-500/50' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50'}`}
          >
            {isOfflineMode ? <WifiOff size={14} /> : <Zap size={14} />}
            {isOfflineMode ? 'Tribunal' : 'En Ligne'}
          </button>
          <button 
            onClick={handleLogout}
            className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white"
            title="Déconnexion"
          >
            <LogOut size={20} />
          </button>
          <div className="w-8 h-8 rounded-full bg-[#c5a059] flex items-center justify-center text-white font-bold text-sm overflow-hidden border border-white/20">
            {profile?.photoURL ? (
              <img src={profile.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              profile?.displayName?.[0]
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-24">
        <div className="max-w-4xl mx-auto p-4 md:p-8">
          {activeTab === 'dictation' && (
            <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-8 py-8 text-center">
              <div className="space-y-4 w-full">
                <div className="space-y-2">
                  <h2 className="text-3xl md:text-4xl font-serif font-bold text-[#1a1a2e]">Nouvelle Note</h2>
                  <p className="text-gray-500 italic">Enregistrez ou écrivez votre compte-rendu</p>
                </div>
                
                <div className="flex justify-center">
                  <div className="bg-white/50 backdrop-blur-md p-1 rounded-xl border border-gray-200 flex gap-1 shadow-sm">
                    <button 
                      onClick={() => setDictationMode('audio')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${dictationMode === 'audio' ? 'bg-[#1a1a2e] text-white shadow-md' : 'text-gray-500 hover:bg-gray-100'}`}
                    >
                      <Mic size={16} /> Audio
                    </button>
                    <button 
                      onClick={() => setDictationMode('text')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${dictationMode === 'text' ? 'bg-[#1a1a2e] text-white shadow-md' : 'text-gray-500 hover:bg-gray-100'}`}
                    >
                      <FileText size={16} /> Écrit
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center space-y-12 w-full">
                {dictationMode === 'audio' ? (
                  <>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={isRecording ? stopRecording : startRecording}
                      className={`w-48 h-48 rounded-full flex items-center justify-center shadow-2xl transition-all ${
                        isRecording 
                          ? 'bg-red-500 text-white animate-pulse' 
                          : 'bg-white text-[#c5a059] border-4 border-[#c5a059]'
                      }`}
                    >
                      {isRecording ? <MicOff size={64} /> : <Mic size={64} />}
                    </motion.button>

                    {isRecording && (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="flex flex-col items-center gap-2"
                      >
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map(i => (
                            <motion.div
                              key={i}
                              animate={{ height: [10, 30, 10] }}
                              transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.1 }}
                              className="w-1 bg-[#c5a059] rounded-full"
                            />
                          ))}
                        </div>
                        <span className="text-red-500 font-medium animate-pulse">Enregistrement en cours...</span>
                      </motion.div>
                    )}
                  </>
                ) : (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full max-w-2xl bg-white/30 backdrop-blur-xl p-8 rounded-3xl border border-white/50 shadow-2xl space-y-6"
                  >
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 uppercase tracking-wider">Saisie Manuelle</label>
                      <textarea 
                        className="w-full p-6 bg-white/80 backdrop-blur-sm rounded-2xl border-2 border-gray-100 focus:border-[#c5a059] outline-none transition-all shadow-inner min-h-[250px] text-gray-700 leading-relaxed"
                        value={transcription}
                        onChange={(e) => setTranscription(e.target.value)}
                        placeholder="Commencez à rédiger votre note ici..."
                      />
                    </div>
                  </motion.div>
                )}

                {(transcription || dictationMode === 'text') && !isRecording && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="w-full space-y-6"
                  >
                    {dictationMode === 'audio' && (
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="text-sm font-bold text-gray-500 uppercase tracking-wider">Transcription (Modifiable)</label>
                          <Badge variant="info">Édition libre</Badge>
                        </div>
                        <textarea 
                          className="w-full p-6 bg-white rounded-xl border-2 border-[#c5a059]/30 focus:border-[#c5a059] outline-none transition-all shadow-sm min-h-[150px] text-gray-700 leading-relaxed italic"
                          value={transcription}
                          onChange={(e) => setTranscription(e.target.value)}
                          placeholder="La transcription apparaîtra ici..."
                        />
                      </div>
                    )}

                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-bold text-gray-500 uppercase tracking-wider">Dossier associé</label>
                        <button 
                          onClick={() => setShowNewCaseModal(true)}
                          className="text-xs font-bold text-[#c5a059] flex items-center gap-1 hover:underline"
                        >
                          <Plus size={14} /> Nouveau dossier
                        </button>
                      </div>
                      <select 
                        className="w-full p-4 bg-white rounded-xl border-2 border-gray-100 focus:border-[#c5a059] outline-none transition-all shadow-sm"
                        value={selectedCase?.id || ''}
                        onChange={(e) => setSelectedCase(cases.find(c => c.id === e.target.value) || null)}
                      >
                        <option value="">Sélectionner un dossier...</option>
                        {cases.map(c => (
                          <option key={c.id} value={c.id}>{c.reference} - {c.title}</option>
                        ))}
                      </select>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Button 
                          variant="outline" 
                          className="py-4 text-xs font-bold border-gray-200 text-gray-500"
                          onClick={() => setShowNewTemplateModal(true)}
                          disabled={!transcription.trim()}
                          icon={Archive}
                        >
                          Enregistrer comme modèle
                        </Button>
                        <Button 
                          variant="primary" 
                          className="py-4 text-lg shadow-lg flex-1"
                          onClick={handleProcessTranscription}
                          disabled={isProcessing || !selectedCase || !transcription.trim()}
                          icon={isProcessing ? undefined : Send}
                        >
                          {isProcessing ? "Automatisation..." : "Valider & Générer"}
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'cases' && !selectedCase && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-serif font-bold text-[#1a1a2e]">Dossiers</h2>
                {profile?.role === 'lawyer' && (
                  <Button variant="outline" size="sm" onClick={() => setShowNewCaseModal(true)} icon={Plus}>Nouveau</Button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-4">
                {cases.map(c => (
                  <CaseRow key={c.id} caseItem={c} onClick={() => setSelectedCase(c)} />
                ))}
                {cases.length === 0 && (
                  <div className="text-center py-12 bg-white rounded-xl border-2 border-dashed border-gray-200">
                    <Briefcase size={48} className="mx-auto text-gray-300 mb-4" />
                    <p className="text-gray-500">Aucun dossier. Créez-en un pour commencer.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'cases' && selectedCase && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <button 
                  onClick={() => setSelectedCase(null)}
                  className="flex items-center gap-2 text-[#c5a059] font-medium hover:underline"
                >
                  <ChevronRight className="rotate-180" size={20} />
                  Retour aux dossiers
                </button>
                <Button 
                  variant="outline" 
                  onClick={handleExportPDF} 
                  icon={FileDown}
                  className="border-[#c5a059] text-[#c5a059] hover:bg-[#c5a059]/10 text-[10px] sm:text-xs h-7 sm:h-8 px-2 sm:px-4"
                >
                  <span className="hidden sm:inline">Exporter </span>PDF
                </Button>
              </div>
              
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-3xl font-serif font-bold text-[#1a1a2e]">{selectedCase.title}</h2>
                  <p className="text-gray-500">{selectedCase.reference} • {selectedCase.jurisdiction}</p>
                </div>
                <Badge variant={selectedCase.status === 'open' ? 'success' : 'warning'}>
                  {selectedCase.status === 'open' ? 'En cours' : 'Clôturé'}
                </Badge>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                  <h3 className="text-lg font-bold text-gray-400 uppercase tracking-widest">Documents & Pièces</h3>
                  <div className="flex gap-2 items-center">
                    {showRequestInput ? (
                      <div className="flex gap-2 items-center animate-in slide-in-from-right-2 w-full sm:w-auto">
                        <input 
                          type="text"
                          placeholder="Nom de la pièce..."
                          className="text-xs px-2 py-1.5 border border-[#c5a059] rounded-lg outline-none flex-1 sm:w-32 bg-white"
                          value={docToRequest}
                          onChange={(e) => setDocToRequest(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleRequestDocument()}
                          autoFocus
                        />
                        <Button 
                          variant="primary" 
                          size="sm" 
                          onClick={handleRequestDocument}
                          className="text-[10px] h-8 px-3"
                        >
                          OK
                        </Button>
                        <button onClick={() => setShowRequestInput(false)} className="text-gray-400 hover:text-gray-600 p-1">
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2 w-full sm:w-auto">
                        {profile?.role === 'lawyer' && (
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => setShowRequestInput(true)}
                            icon={ExternalLink}
                            className="text-xs border-[#c5a059] text-[#c5a059] flex-1 sm:flex-none"
                          >
                            Demander
                          </Button>
                        )}
                        <label className="cursor-pointer bg-[#c5a059] text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#b08d4a] transition-colors flex-1 sm:flex-none">
                          <Upload size={14} />
                          Ajouter
                          <input type="file" className="hidden" onChange={handleFileUpload} />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {documents.map(doc => (
                    <div key={doc.id} className="bg-white p-3 rounded-xl border border-gray-100 flex items-center gap-3 shadow-sm">
                      <div className="p-2 bg-gray-50 rounded-lg text-[#c5a059]">
                        <Paperclip size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#1a1a2e] truncate">{doc.name}</p>
                        <p className="text-[10px] text-gray-400">{(doc.size / 1024).toFixed(1)} KB • {format(new Date(doc.createdAt?.seconds * 1000 || Date.now()), 'dd/MM/yy')}</p>
                      </div>
                      <a 
                        href={doc.data} 
                        download={doc.name}
                        className="p-2 text-gray-400 hover:text-[#c5a059] transition-colors"
                      >
                        <Download size={18} />
                      </a>
                    </div>
                  ))}
                  {documents.length === 0 && (
                    <div className="col-span-full text-center py-6 text-gray-400 text-sm italic border-2 border-dashed border-gray-100 rounded-xl">
                      Aucune pièce jointe.
                    </div>
                  )}
                </div>

                <h3 className="text-lg font-bold text-gray-400 uppercase tracking-widest pt-4">Notes & Rapports</h3>
                {events.map(event => (
                  <EventCard key={event.id} event={event} setToast={setToast} profile={profile} />
                ))}
                {events.length === 0 && (
                  <div className="text-center py-12 text-gray-400 italic">
                    Aucune note pour ce dossier.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'templates' && (
            <div className="space-y-6 py-4 md:py-8">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 px-2 sm:px-0">
                <div className="space-y-1 text-left">
                  <h2 className="text-2xl md:text-3xl font-serif font-bold text-[#1a1a2e]">Le Coffre-Fort</h2>
                  <p className="text-sm text-gray-500 italic">Vos modèles de documents sécurisés</p>
                </div>
                <Button 
                  onClick={() => setShowNewTemplateModal(true)}
                  icon={Plus}
                  className="shadow-lg w-full sm:w-auto py-3 sm:py-2"
                >
                  Nouveau Modèle
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {templates.map(template => (
                  <Card key={template.id} className="p-4 md:p-6 hover:border-[#c5a059]/50 transition-all group cursor-pointer border-gray-200/60 shadow-sm">
                    <div className="flex justify-between items-start mb-3 md:mb-4">
                      <div className="p-2 md:p-3 bg-[#f5f2ed] rounded-xl md:rounded-2xl text-[#c5a059] group-hover:bg-[#c5a059] group-hover:text-white transition-all shadow-sm">
                        <Archive size={18} className="md:w-6 md:h-6" />
                      </div>
                      <Badge variant="outline" className="capitalize text-[9px] px-1.5">{template.category}</Badge>
                    </div>
                    <h3 className="text-base md:text-lg font-bold text-[#1a1a2e] mb-1 md:mb-2 line-clamp-1">{template.title}</h3>
                    <p className="text-[11px] md:text-sm text-gray-500 line-clamp-2 md:line-clamp-3 mb-3 md:mb-4 leading-relaxed">{template.content}</p>
                    <div className="flex gap-2">
                      <Button 
                        variant="ghost" 
                        className="text-[9px] md:text-[10px] h-8 px-2 flex-1 border border-gray-100 bg-gray-50/50"
                        onClick={() => {
                          navigator.clipboard.writeText(template.content);
                          setToast({ message: "Modèle copié !", type: 'success' });
                        }}
                      >
                        Copier
                      </Button>
                      <Button 
                        variant="ghost" 
                        className="text-[9px] md:text-[10px] h-8 px-2 flex-1 border border-gray-100 bg-gray-50/50"
                        onClick={() => {
                          setTranscription(template.content);
                          setActiveTab('dictation');
                          setDictationMode('text');
                        }}
                      >
                        Utiliser
                      </Button>
                    </div>
                  </Card>
                ))}
                {templates.length === 0 && (
                  <div className="col-span-full flex flex-col items-center justify-center py-20 bg-white/40 rounded-3xl border-2 border-dashed border-gray-200">
                    <FileBox size={48} className="text-gray-300 mb-4" />
                    <p className="text-gray-400 italic">Votre coffre-fort est vide.</p>
                    <Button 
                      variant="ghost" 
                      className="mt-4 text-[#c5a059] border border-[#c5a059]/20"
                      onClick={() => setShowNewTemplateModal(true)}
                    >
                      Créer votre premier modèle
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-8">
              <div className="flex justify-between items-end">
                <h2 className="text-2xl font-serif font-bold text-[#1a1a2e]">Mon Profil</h2>
                <Badge variant="success">Compte Vérifié</Badge>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="md:col-span-2 p-8 space-y-8">
                  <div className="flex flex-col md:flex-row items-center gap-8">
                    <div className="relative">
                      <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-[#1a1a2e] to-[#c5a059] flex items-center justify-center text-white text-5xl font-serif font-bold shadow-2xl overflow-hidden border-2 border-white/20">
                        {profile?.photoURL ? (
                          <img src={profile.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          profile?.displayName?.[0]
                        )}
                      </div>
                      <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-white p-2 rounded-xl shadow-lg border-4 border-white">
                        <CheckCircle2 size={20} />
                      </div>
                    </div>
                    <div className="text-center md:text-left space-y-2">
                      <h4 className="text-3xl font-serif font-bold text-[#1a1a2e]">{profile?.displayName}</h4>
                      <p className="text-gray-500 flex items-center justify-center md:justify-start gap-2">
                        <UserIcon size={16} className="text-[#c5a059]" />
                        Avocat à la Cour
                      </p>
                      <p className="text-gray-500 flex items-center justify-center md:justify-start gap-2">
                        <Briefcase size={16} className="text-[#c5a059]" />
                        {profile?.lawFirmId || 'Cabinet WiLex & Associés'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-8 border-t border-gray-100">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Email Professionnel</p>
                      <p className="text-gray-700 font-medium">{profile?.email}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Spécialité</p>
                      <p className="text-gray-700 font-medium">{profile?.specialty || 'Droit des Affaires / OHADA'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Membre depuis</p>
                      <p className="text-gray-700 font-medium">{profile?.createdAt ? format(new Date(profile.createdAt), 'MMMM yyyy', { locale: fr }) : 'N/A'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">ID Barreau</p>
                      <p className="text-gray-700 font-medium">{profile?.barId || 'SN-DKR-2024-882'}</p>
                    </div>
                  </div>
                </Card>

                <div className="space-y-6">
                  <Card className="p-6 bg-[#1a1a2e] text-white">
                    <h5 className="font-bold mb-4 flex items-center gap-2">
                      <Clock size={18} className="text-[#c5a059]" />
                      Statistiques d'Automatisation
                    </h5>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-white/70">Notes Dictées</span>
                        <span className="font-bold">{totalEventsCount || events.length}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-white/70">Dossiers Actifs</span>
                        <span className="font-bold">{cases.length}</span>
                      </div>
                      <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                        <div className="bg-[#c5a059] h-full w-3/4" style={{ width: `${Math.min(100, (totalEventsCount / 50) * 100)}%` }}></div>
                      </div>
                      <p className="text-[10px] text-white/50 italic">Utilisation de {Math.round(Math.min(100, (totalEventsCount / 50) * 100))}% du quota d'automatisation ce mois-ci</p>
                    </div>
                  </Card>

                  <div className="space-y-3">
                    <Button variant="outline" className="w-full justify-start" icon={Settings} onClick={() => setShowProfileEditModal(true)}>
                      Paramètres du Cabinet
                    </Button>
                    <Button variant="ghost" className="w-full justify-start text-red-500 hover:bg-red-50" onClick={handleLogout} icon={LogOut}>
                      Se déconnecter
                    </Button>
                  </div>
                </div>
              </div>

              <div className="text-center text-xs text-gray-400 pt-8 border-t border-gray-100">
                WiLex v2.1 • Plateforme Sécurisée • Conforme RGPD & Normes OHADA
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#1a1a2e] text-white border-t border-white/10 flex justify-around p-2 z-40">
        {profile?.role === 'lawyer' && (
          <NavButton 
            active={activeTab === 'dictation'} 
            onClick={() => { setActiveTab('dictation'); setSelectedCase(null); }} 
            icon={Mic} 
            label="Dictée" 
          />
        )}
        <NavButton 
          active={activeTab === 'cases'} 
          onClick={() => setActiveTab('cases')} 
          icon={Briefcase} 
          label="Dossiers" 
        />
        {profile?.role === 'lawyer' && (
          <NavButton 
            active={activeTab === 'templates'} 
            onClick={() => setActiveTab('templates')} 
            icon={FileBox} 
            label="Modèles" 
          />
        )}
        <NavButton 
          active={activeTab === 'profile'} 
          onClick={() => setActiveTab('profile')} 
          icon={UserIcon} 
          label="Profil" 
        />
      </nav>

      {/* New Case Modal */}
      <AnimatePresence>
        {showNewCaseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white/70 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-white/50"
            >
              <div className="p-6 border-b border-white/20 flex justify-between items-center bg-white/30">
                <h3 className="text-xl font-bold text-[#1a1a2e]">Nouveau Dossier</h3>
                <button onClick={() => setShowNewCaseModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                  <Plus className="rotate-45" />
                </button>
              </div>
              <form className="p-6 space-y-4" onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const newCase = {
                  reference: formData.get('reference'),
                  title: formData.get('title'),
                  lawyerId: profile?.uid,
                  clientId: formData.get('clientId') || '', // This could be a user ID or email
                  status: 'open',
                  jurisdiction: formData.get('jurisdiction'),
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                };
                await addDoc(collection(db, 'cases'), newCase);
                setShowNewCaseModal(false);
                setToast({ message: "Dossier créé avec succès", type: 'success' });
              }}>
                <Input label="Référence" name="reference" placeholder="REF-2024-001" required />
                <Input label="Titre du dossier" name="title" placeholder="Affaire Nom vs Nom" required />
                <Input label="Juridiction" name="jurisdiction" placeholder="Tribunal de Dakar" required />
                <Input label="ID / Email du Client (Optionnel)" name="clientId" placeholder="client@email.com" />
                <div className="pt-4 flex gap-3">
                  <Button variant="ghost" className="flex-1" onClick={() => setShowNewCaseModal(false)}>Annuler</Button>
                  <Button variant="primary" className="flex-1" type="submit">Créer</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* New Template Modal */}
      <AnimatePresence>
        {showNewTemplateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white/70 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-white/50"
            >
              <div className="p-6 border-b border-white/20 flex justify-between items-center bg-white/30">
                <h3 className="text-xl font-bold text-[#1a1a2e]">Nouveau Modèle</h3>
                <button onClick={() => setShowNewTemplateModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                  <Plus className="rotate-45" />
                </button>
              </div>
              <form className="p-6 space-y-4" onSubmit={async (e) => {
                e.preventDefault();
                if (isSavingTemplate) return;
                
                setIsSavingTemplate(true);
                try {
                  const formData = new FormData(e.currentTarget);
                  const newTemplate = {
                    title: formData.get('title'),
                    category: formData.get('category'),
                    content: formData.get('content'),
                    lawyerId: profile?.uid,
                    createdAt: new Date().toISOString()
                  };
                  
                  if (!newTemplate.title || !newTemplate.content) {
                    throw new Error("Le titre et le contenu sont obligatoires");
                  }

                  await addDoc(collection(db, 'templates'), newTemplate);
                  setShowNewTemplateModal(false);
                  setToast({ message: "Modèle ajouté au coffre-fort", type: 'success' });
                } catch (error: any) {
                  setToast({ message: error.message || "Erreur lors de l'enregistrement", type: 'error' });
                } finally {
                  setIsSavingTemplate(false);
                }
              }}>
                <Input label="Titre du modèle" name="title" placeholder="Rapport d'audience standard" required />
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Catégorie</label>
                  <select 
                    name="category"
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
                  >
                    <option value="rapport">Rapport</option>
                    <option value="courrier">Courrier</option>
                    <option value="acte">Acte</option>
                    <option value="autre">Autre</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Contenu du modèle</label>
                  <textarea 
                    name="content"
                    rows={6}
                    defaultValue={transcription}
                    placeholder="Saisissez le texte du modèle ici..."
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all resize-none"
                    required
                  />
                </div>
                <div className="pt-4 flex gap-3">
                  <Button 
                    variant="ghost" 
                    className="flex-1" 
                    onClick={() => setShowNewTemplateModal(false)}
                    disabled={isSavingTemplate}
                  >
                    Annuler
                  </Button>
                  <Button 
                    variant="primary" 
                    className="flex-1" 
                    type="submit"
                    disabled={isSavingTemplate}
                  >
                    {isSavingTemplate ? "Enregistrement..." : "Enregistrer"}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Edit Modal */}
      <AnimatePresence>
        {showProfileEditModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white/70 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-white/50"
            >
              <div className="p-6 border-b border-white/20 flex justify-between items-center bg-white/30">
                <h3 className="text-xl font-bold text-[#1a1a2e]">Paramètres du Profil</h3>
                <button onClick={() => setShowProfileEditModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                  <Plus className="rotate-45" />
                </button>
              </div>
              <form className="p-6 space-y-4" onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const updatedProfile = {
                  ...profile,
                  displayName: formData.get('displayName'),
                  role: formData.get('role'),
                  specialty: formData.get('specialty'),
                  barId: formData.get('barId'),
                  lawFirmId: formData.get('lawFirmId'),
                  photoURL: formData.get('photoURL'),
                };
                
                if (profile?.uid) {
                  await setDoc(doc(db, 'users', profile.uid), updatedProfile, { merge: true });
                  setProfile(updatedProfile as UserProfile);
                }
                setShowProfileEditModal(false);
                setToast({ message: "Profil mis à jour", type: 'success' });
              }}>
                <Input label="Nom Complet" name="displayName" defaultValue={profile?.displayName} required />
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Rôle</label>
                  <select 
                    name="role"
                    defaultValue={profile?.role}
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
                  >
                    <option value="lawyer">Avocat</option>
                    <option value="client">Client</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">Photo de Profil</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      name="photoURL" 
                      defaultValue={profile?.photoURL} 
                      placeholder="URL de la photo..."
                      className="flex-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
                    />
                    <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 p-2 rounded-lg transition-colors flex items-center justify-center">
                      <Plus size={20} className="text-gray-600" />
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              const base64String = reader.result as string;
                              // We'll update the input value manually or just handle it in submit
                              const input = e.target.parentElement?.previousElementSibling as HTMLInputElement;
                              if (input) input.value = base64String;
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <Input label="Cabinet" name="lawFirmId" defaultValue={profile?.lawFirmId || 'Cabinet WiLex & Associés'} />
                <Input label="Spécialité" name="specialty" defaultValue={profile?.specialty || 'Droit des Affaires / OHADA'} />
                <Input label="ID Barreau" name="barId" defaultValue={profile?.barId || 'SN-DKR-2024-882'} />
                
                <div className="pt-4 flex gap-3">
                  <Button variant="ghost" className="flex-1" onClick={() => setShowProfileEditModal(false)}>Annuler</Button>
                  <Button variant="primary" className="flex-1" type="submit">Enregistrer</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={`fixed bottom-24 left-1/2 -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-50 flex items-center gap-3 backdrop-blur-md border border-white/20 ${
              toast.type === 'success' ? 'bg-[#1a1a2e]/90 text-white' : 'bg-red-600/90 text-white'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle2 size={20} className="text-[#c5a059]" /> : <Plus className="rotate-45" size={20} />}
            <span className="font-medium">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Sub-components ---

const NavButton = ({ active, onClick, icon: Icon, label }: any) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center gap-1 p-2 transition-all ${active ? 'text-[#c5a059]' : 'text-white/50 hover:text-white'}`}
  >
    <Icon size={24} />
    <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
  </button>
);

const CaseRow = ({ caseItem, onClick }: any) => (
  <button 
    onClick={onClick}
    className="w-full bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md hover:border-[#c5a059]/30 transition-all flex items-center justify-between group text-left"
  >
    <div className="flex items-center gap-4 overflow-hidden">
      <div className="shrink-0 w-12 h-12 rounded-lg bg-gray-50 flex items-center justify-center text-[#1a1a2e] group-hover:bg-[#c5a059]/10 group-hover:text-[#c5a059] transition-colors">
        <Briefcase size={24} />
      </div>
      <div className="min-w-0">
        <h4 className="font-bold text-[#1a1a2e] truncate">{caseItem.title}</h4>
        <p className="text-xs text-gray-500 truncate">{caseItem.reference}</p>
      </div>
    </div>
    <ChevronRight className="text-gray-300 group-hover:text-[#c5a059] transition-colors" size={20} />
  </button>
);

const EventCard = ({ event, setToast, profile }: any) => {
  const [showTechnical, setShowTechnical] = useState(true);

  return (
    <Card className="p-6 space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-[#f5f2ed] rounded-lg text-[#c5a059]">
            <FileText size={20} />
          </div>
          <div>
            <h4 className="font-bold text-[#1a1a2e] capitalize">{event.type}</h4>
            <p className="text-xs text-gray-500">{format(new Date(event.date), 'dd MMMM yyyy à HH:mm', { locale: fr })}</p>
          </div>
        </div>
        <div className="flex bg-gray-100 p-1 rounded-lg">
          <button 
            onClick={() => setShowTechnical(true)}
            className={`px-3 py-1 text-xs rounded-md transition-all ${showTechnical ? 'bg-white shadow-sm text-[#1a1a2e] font-bold' : 'text-gray-500'}`}
          >
            Technique
          </button>
          <button 
            onClick={() => setShowTechnical(false)}
            className={`px-3 py-1 text-xs rounded-md transition-all ${!showTechnical ? 'bg-white shadow-sm text-[#1a1a2e] font-bold' : 'text-gray-500'}`}
          >
            Client
          </button>
        </div>
      </div>

      <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
        <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
          {showTechnical ? event.reportTechnical : event.reportClient}
        </p>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        <div className="flex items-center gap-2 text-[10px] text-gray-400">
          <CheckCircle2 size={12} className="text-emerald-500" />
          Généré par WiLex Automate
        </div>
        <div className="flex gap-2">
          <Button 
            variant="ghost" 
            className="text-[10px] h-7 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700" 
            onClick={() => {
              const text = event.reportClient; // Restricted to client report
              const lawyerName = profile?.displayName || 'votre avocat';
              const intro = `*WiLex - Diligence Avocat*\n\nBonjour, Maître ${lawyerName} vous transmet le compte-rendu de l'audience :\n\n`;
              const fullMessage = intro + text;
              const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;
              window.open(whatsappUrl, '_blank');
            }}
            icon={MessageSquare}
          >
            WhatsApp
          </Button>
          <Button variant="ghost" className="text-[10px] h-7 px-2 border border-gray-100" onClick={async () => {
            const shareData = {
              title: `Rapport WiLex: ${event.type}`,
              text: showTechnical ? event.reportTechnical : event.reportClient,
              url: window.location.href
            };
            
            try {
              // Check if we are in an iframe
              const isIframe = window.self !== window.top;
              
              if (!isIframe && navigator.share && navigator.canShare && navigator.canShare(shareData)) {
                await navigator.share(shareData);
              } else {
                throw new Error('Share not supported or in iframe');
              }
            } catch (err) {
              try {
                await navigator.clipboard.writeText(shareData.text);
                setToast({ message: 'Copié dans le presse-papier !', type: 'success' });
              } catch (clipErr) {
                // Final fallback: just notify user
                setToast({ message: 'Erreur de partage. Texte sélectionnable ci-dessus.', type: 'error' });
              }
            }
          }}>Partager</Button>
        </div>
      </div>
    </Card>
  );
};

const Input = ({ label, ...props }: any) => (
  <div className="space-y-1">
    <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">{label}</label>
    <input 
      {...props}
      className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#c5a059] focus:border-transparent outline-none transition-all"
    />
  </div>
);
