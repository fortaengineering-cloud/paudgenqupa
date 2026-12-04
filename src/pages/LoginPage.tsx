import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Loader2, Mail, Phone, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchUserRoles,
  getDefaultRouteForRole,
  loginParentWithPhone,
  loginStaffWithEmail,
  resolvePrimaryRole,
} from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import LogoMark from "@/components/LogoMark";
import InstallPWAButton from "@/components/InstallPWAButton";

export default function LoginPage() {
  const { user, primaryRole, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<"parent" | "staff">("parent");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && user && primaryRole) {
    return <Navigate to={getDefaultRouteForRole(primaryRole)} replace />;
  }

  const handleParentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await loginParentWithPhone(phone, password);
      const roles = await fetchUserRoles(data.user.id);
      const role = resolvePrimaryRole(roles) ?? "parent";
      toast({
        title: "Assalamu'alaikum! / Welcome!",
        description: "Berhasil masuk ke Portal Orang Tua / Signed in to Parent Portal.",
      });
      navigate(getDefaultRouteForRole(role), { replace: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Nomor WhatsApp atau password salah / Invalid phone or password.";
      toast({
        title: "Gagal Masuk / Login Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await loginStaffWithEmail(email, password);
      const roles = await fetchUserRoles(data.user.id);
      const role = resolvePrimaryRole(roles);
      if (role === "admin_ppdb") {
        navigate("/akses-ppdb", { replace: true });
        return;
      }
      if (!role || (role !== "admin" && role !== "admin_tk" && role !== "teacher")) {
        toast({
          title: "Akses Ditolak / Access Denied",
          description: "Akun ini bukan akun Guru atau Admin TK / Not a Teacher or TK Admin account.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Berhasil Masuk / Signed In",
        description:
          role === "admin" || role === "admin_tk"
            ? "Selamat datang di Ruang Admin / Welcome to Admin Workspace."
            : "Selamat datang di Ruang Guru / Welcome to Teacher Workspace.",
      });
      navigate(getDefaultRouteForRole(role), { replace: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Email atau password salah / Invalid email or password.";
      toast({
        title: "Gagal Masuk / Login Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#FAF8F3] geometric-watermark px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-teal-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Beranda / Home
          </Link>
          <div className="flex items-center gap-2">
            <InstallPWAButton />
            <span className="text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
              edu-tunas.genqupa.com
            </span>
          </div>
        </div>

        <Card className="border border-teal-900/10 shadow-xl shadow-teal-950/5 rounded-2xl bg-white/95 backdrop-blur-sm">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto mb-2 p-2.5 rounded-2xl bg-teal-50/80 border border-teal-100 inline-flex">
              <LogoMark className="w-12 h-12" imageClassName="w-12 h-12" />
            </div>
            <CardTitle className="text-xl font-bold text-slate-900">
              TK/PAUD Tunas GenQuPa
            </CardTitle>
            <CardDescription className="text-slate-600">
              Rapor Digital &amp; Perkembangan Anak / Digital Report Card
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-0">
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                setActiveTab(v as "parent" | "staff");
                setPassword("");
              }}
              className="w-full"
            >
              <TabsList className="grid grid-cols-2 w-full h-auto p-1 bg-[#F3EFE6] rounded-xl mb-5">
                <TabsTrigger
                  value="parent"
                  className="rounded-lg py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-teal-800 data-[state=active]:shadow-sm flex items-center gap-1.5"
                >
                  <Users className="h-4 w-4" />
                  Orang Tua / Parent
                </TabsTrigger>
                <TabsTrigger
                  value="staff"
                  className="rounded-lg py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-teal-800 data-[state=active]:shadow-sm flex items-center gap-1.5"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Guru &amp; Admin / Staff
                </TabsTrigger>
              </TabsList>

              <TabsContent value="parent">
                <form onSubmit={handleParentLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="parent-phone" className="text-slate-700 font-medium">
                      Nomor WhatsApp / Phone Number
                    </Label>
                    <div className="relative">
                      <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        id="parent-phone"
                        type="tel"
                        inputMode="tel"
                        placeholder="081234567890"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                        className="pl-9 rounded-xl border-slate-200 focus-visible:ring-teal-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="parent-password" className="text-slate-700 font-medium">
                      Kata Sandi / Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="parent-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Masukkan kata sandi"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="pr-10 rounded-xl border-slate-200 focus-visible:ring-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold shadow-sm"
                  >
                    {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Masuk Orang Tua / Parent Sign In
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="staff">
                <form onSubmit={handleStaffLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="staff-email" className="text-slate-700 font-medium">
                      Email Guru atau Admin / Staff Email
                    </Label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        id="staff-email"
                        type="email"
                        placeholder="guru@tunasgenqupa.sch.id"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="pl-9 rounded-xl border-slate-200 focus-visible:ring-teal-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="staff-password" className="text-slate-700 font-medium">
                      Kata Sandi / Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="staff-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Masukkan kata sandi"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="pr-10 rounded-xl border-slate-200 focus-visible:ring-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold shadow-sm"
                  >
                    {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Masuk Staf / Staff Sign In
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>

          <CardFooter className="flex flex-col gap-2 border-t border-slate-100 pt-4 text-center">
            <p className="text-xs text-slate-500">
              Islamic Montessori Early Childhood Education • TK/PAUD Tunas GenQuPa
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
