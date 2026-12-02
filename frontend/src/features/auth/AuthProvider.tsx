import { createContext, useCallback, useContext, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type UserOut } from "../../lib/api";
import { queryKeys } from "../../lib/queryKeys";

type Credentials = { email: string; password: string };
type Registration = Credentials & { fullName: string };

type AuthState = {
  user: UserOut | null;
  loading: boolean;
  login: (input: Credentials) => Promise<UserOut>;
  register: (input: Registration) => Promise<UserOut>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Reads /api/auth/me. The session cookie is the only credential; nothing secret is held here.
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        return await api<UserOut>("/api/auth/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: Infinity,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: (input: Credentials) =>
      api<UserOut>("/api/auth/login", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: (user) => queryClient.setQueryData(queryKeys.me, user),
  });

  const registerMutation = useMutation({
    mutationFn: (input: Registration) =>
      api<UserOut>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          full_name: input.fullName,
        }),
      }),
    onSuccess: (user) => queryClient.setQueryData(queryKeys.me, user),
  });

  const logoutMutation = useMutation({
    mutationFn: () => api<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
    onSettled: () => {
      queryClient.setQueryData(queryKeys.me, null);
      queryClient.removeQueries({ queryKey: ["submissions"] });
      queryClient.removeQueries({ queryKey: ["submission"] });
      // Admin data (user emails, logs, settings) must not survive into the next session in this tab.
      queryClient.removeQueries({ queryKey: ["admin"] });
    },
  });

  const login = useCallback((input: Credentials) => loginMutation.mutateAsync(input), [loginMutation]);
  const register = useCallback(
    (input: Registration) => registerMutation.mutateAsync(input),
    [registerMutation],
  );
  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const value: AuthState = {
    user: me.data ?? null,
    loading: me.isPending,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
