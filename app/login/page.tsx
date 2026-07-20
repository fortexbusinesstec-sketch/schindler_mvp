"use client";

import { useState } from "react";
import { Mail, Lock, Loader2, Eye, EyeOff, ShieldCheck, ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { loginAction } from "./actions";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [clearingCookies, setClearingCookies] = useState(false);
  const router = useRouter();

  const routerRef = router;

  async function clearCookies() {
    setClearingCookies(true);
    try {
      await fetch('/api/clear-cookies');
      toast.success('Cookies limpiadas. Intenta iniciar sesión nuevamente.');
    } catch (error) {
      toast.error('Error al limpiar cookies');
    } finally {
      setClearingCookies(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);

    const formData = new FormData(event.currentTarget);
    
    console.log("Submitting login form...");
    console.log("Email:", formData.get('email'));

    const result = await loginAction(formData);

    console.log("Login result:", result);

    if (result.success) {
      toast.success("¡Bienvenido de nuevo!");
      setTimeout(() => {
        if (result.user?.role === 'TECHNICIAN') {
          routerRef.push("/tecnico");
        } else {
          routerRef.push("/dashboard");
        }
      }, 500);
    } else {
      toast.error(result.message || "Credenciales incorrectas");
      console.error("Login error:", result.message);
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center relative bg-slate-50 overflow-hidden font-sans">
      {/* Background Ornaments */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-red-100 rounded-full blur-[120px] opacity-60" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-red-100 rounded-full blur-[120px] opacity-60" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full opacity-[0.03]" 
          style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '32px 32px' }} 
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="relative z-10 w-full max-w-[440px] px-6 py-12"
      >
        <Card className="border-white/40 bg-white/70 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] overflow-hidden">
          <CardContent className="p-0">
            {/* Upper Accent Bar */}
            <div className="h-2 w-full bg-gradient-to-r from-red-600 via-red-700 to-red-800" />
            
            <div className="px-8 pt-12 pb-14">
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="mb-10 flex flex-col items-center"
              >
                  <div className="relative group mb-6">
                    <div className="absolute -inset-4 bg-red-500/10 rounded-full blur-xl group-hover:bg-red-500/20 transition-all duration-500 scale-0 group-hover:scale-100" />
                    <div className="w-20 h-20 rounded-3xl bg-white border border-slate-100 shadow-sm flex items-center justify-center animate-float relative z-10">
                      <div className="w-12 h-12 rounded-2xl bg-red-600 shadow-red-100 shadow-xl flex items-center justify-center text-white">
                        <ShieldCheck className="h-7 w-7" />
                      </div>
                    </div>
                  </div>
                <div className="text-center space-y-2">
                  <h1 className="text-4xl font-black tracking-tight text-slate-900">
                    Hola de nuevo
                  </h1>
                  <p className="text-slate-500 font-medium max-w-[280px] mx-auto">
                    Accede a tu panel de control para gestionar tus operaciones.
                  </p>
                </div>
              </motion.div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <motion.div 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Correo Electrónico
                    </label>
                    <div className="relative group">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-red-600 transition-colors duration-300">
                        <Mail className="h-5 w-5" />
                      </div>
                      <Input
                        name="email"
                        required
                        placeholder="ejemplo@correo.com"
                        type="email"
                        className="h-14 border-slate-100 bg-slate-50/50 pl-12 rounded-2xl focus:bg-white focus:border-red-400 focus:ring-4 focus:ring-red-500/10 transition-all duration-300 placeholder:text-slate-300 font-medium"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Contraseña
                    </label>
                    <div className="relative group">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-red-600 transition-colors duration-300">
                        <Lock className="h-5 w-5" />
                      </div>
                      <Input
                        name="password"
                        required
                        placeholder="••••••••"
                        type={showPassword ? "text" : "password"}
                        className="h-14 border-slate-100 bg-slate-50/50 pl-12 pr-12 rounded-2xl focus:bg-white focus:border-red-400 focus:ring-4 focus:ring-red-500/10 transition-all duration-300 placeholder:text-slate-300 font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                   initial={{ opacity: 0, scale: 0.95 }}
                   animate={{ opacity: 1, scale: 1 }}
                   transition={{ delay: 0.4 }}
                >
                  <Button
                    type="submit"
                    disabled={loading}
                    className="h-14 w-full bg-red-600 hover:bg-red-700 text-white font-bold text-lg rounded-2xl shadow-xl shadow-red-100 transition-all duration-300 active:scale-[0.98] group overflow-hidden relative"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full duration-1000 transition-transform ease-in-out" />
                    
                    <AnimatePresence mode="wait">
                      {loading ? (
                        <motion.div 
                          key="loading"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="flex items-center gap-2"
                        >
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>Verificando...</span>
                        </motion.div>
                      ) : (
                        <motion.div 
                          key="normal"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="flex items-center justify-center gap-2"
                        >
                          <span>Acceder</span>
                          <ArrowRight className="h-5 w-5 group-hover:translate-x-1 duration-300" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </Button>
                </motion.div>
              </form>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="mt-4 text-center"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearCookies}
                  disabled={clearingCookies}
                  className="text-xs text-slate-500 hover:text-slate-700"
                >
                  {clearingCookies ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Limpiando...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3 w-3 mr-1" />
                      Limpiar sesión anterior
                    </>
                  )}
                </Button>
              </motion.div>
            </div>
          </CardContent>
        </Card>

        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="mt-8 text-center text-slate-400 text-sm font-medium"
        >
          © {new Date().getFullYear()} Schindler Center. Todos los derechos reservados.
        </motion.p>
      </motion.div>

      <style jsx global>{`
        @keyframes float {
          0% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
          100% { transform: translateY(0px); }
        }
        .animate-float {
          animation: float 6s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
