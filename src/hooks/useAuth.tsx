import {
  useState,
  useEffect,
  createContext,
  useContext,
  useCallback,
  type ReactNode,
} from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { fetchUserRoles, logout, resolvePrimaryRole } from "@/lib/auth";
import type { AppRole, Profile } from "@/types/database";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: AppRole[];
  primaryRole: AppRole | null;
  isAdminUser: boolean;
  isTeacherUser: boolean;
  isParentUser: boolean;
  loading: boolean;
  hasRole: (allowed: AppRole | AppRole[]) => boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  roles: [],
  primaryRole: null,
  isAdminUser: false,
  isTeacherUser: false,
  isParentUser: false,
  loading: true,
  hasRole: () => false,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  const loadUserContext = useCallback(async (userId: string) => {
    const [profileRes, userRoles] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      fetchUserRoles(userId),
    ]);

    setProfile((profileRes.data as Profile | null) ?? null);
    setRoles(userRoles);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      await loadUserContext(user.id);
    }
  }, [user?.id, loadUserContext]);

  const signOut = useCallback(async () => {
    await logout();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
  }, []);

  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        if (event !== "TOKEN_REFRESHED") {
          setUser((prev) => {
            if (!prev || prev.id !== nextSession.user.id) {
              setLoading(true);
            }
            return nextSession.user;
          });
        }
        setTimeout(async () => {
          if (!mounted) return;
          await loadUserContext(nextSession.user.id);
          if (mounted) setLoading(false);
        }, 0);
      } else {
        setProfile(null);
        setRoles([]);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      if (initialSession?.user) {
        await loadUserContext(initialSession.user.id);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const primaryRole = resolvePrimaryRole(roles);
  const isAdminUser = roles.includes("admin") || roles.includes("admin_tk");
  const isTeacherUser = roles.includes("teacher");
  const isParentUser = roles.includes("parent");

  const hasRole = useCallback(
    (allowed: AppRole | AppRole[]) => {
      const list = Array.isArray(allowed) ? allowed : [allowed];
      return list.some((r) => roles.includes(r));
    },
    [roles]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        roles,
        primaryRole,
        isAdminUser,
        isTeacherUser,
        isParentUser,
        loading,
        hasRole,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
