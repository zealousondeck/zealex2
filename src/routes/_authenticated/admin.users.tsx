import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getUserOriginsServer, updateUserIdentityServer } from "@/lib/admin-identity.functions";
import { useMyRoles } from "@/lib/permissions";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Search, Shield, ShieldOff, UserX, UserCheck, Ban } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useAdminUsers,
  useAdminRoles,
  useGrantRole,
  useRevokeRole,
  useSetProfileStatus,
} from "@/lib/admin-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersPage,
});

const STATUS_STYLES: Record<string, string> = {
  active: "bg-success/10 text-success",
  suspended: "bg-gold-soft text-foreground",
  banned: "bg-destructive/10 text-destructive",
};

function UsersPage() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const { data: myRoles = [] } = useMyRoles();
  const isFullAdmin = myRoles.includes("admin") || myRoles.includes("super_admin");
  const loadOrigins = useServerFn(getUserOriginsServer);
  const saveIdentity = useServerFn(updateUserIdentityServer);
  const { data: origins = {} } = useQuery({ queryKey: ["admin", "user-origins"], queryFn: () => loadOrigins() });
  const [editUser, setEditUser] = useState<{ id: string; fullName: string; phone: string; country: string } | null>(null);
  const { data: users, isLoading, isError, error } = useAdminUsers(search);
  const { data: roles, isError: rolesError } = useAdminRoles();
  const grant = useGrantRole();
  const revoke = useRevokeRole();
  const setStatus = useSetProfileStatus();

  const rolesByUser = new Map<string, Set<string>>();
  for (const r of roles ?? []) {
    if (!rolesByUser.has(r.user_id)) rolesByUser.set(r.user_id, new Set());
    rolesByUser.get(r.user_id)!.add(r.role);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            {isError ? "Unable to load accounts" : `${users?.length ?? 0} account${(users?.length ?? 0) === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, referral code"
            className="pl-9"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-secondary/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Email · Phone</th>
                <th className="px-4 py-3">Referral</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7} className="px-4 py-4">
                      <div className="h-6 rounded bg-secondary" />
                    </td>
                  </tr>
                ))}
              {(isError || rolesError) && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-destructive">
                    {error instanceof Error ? error.message : "Unable to load users or staff roles."}
                  </td>
                </tr>
              )}
              {(users ?? []).map((u) => {
                const userRoles = Array.from(rolesByUser.get(u.id) ?? []);
                const isAdmin = userRoles.includes("admin") || userRoles.includes("super_admin");
                return (
                  <tr key={u.id} className="hover:bg-secondary/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-gold-soft font-bold uppercase">
                          {(u.full_name || u.email || "?").charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{u.full_name ?? "—"}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {u.id.slice(0, 8)}…
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="truncate">{u.email ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">{u.phone ?? "—"} · <span className="font-bold text-gold">Origin: {origins[u.id]?.country ?? "NG"}</span></p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs">
                        {u.referral_code ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {userRoles.length === 0 ? (
                          <span className="text-xs text-muted-foreground">user</span>
                        ) : (
                          userRoles.map((r) => (
                            <span
                              key={r}
                              className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold uppercase"
                            >
                              {r}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                          STATUS_STYLES[u.account_status] ?? "bg-secondary",
                        )}
                      >
                        {u.account_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="outline">
                            Manage
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {isFullAdmin && (<DropdownMenuItem onClick={() => setEditUser({ id: u.id, fullName: u.full_name ?? "", phone: u.phone ?? "", country: origins[u.id]?.country ?? "NG" })}>Edit Identity / Data</DropdownMenuItem>)}<DropdownMenuLabel>Account status</DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={() =>
                              setStatus.mutate(
                                { id: u.id, status: "active" },
                                { onSuccess: () => toast.success("Activated") },
                              )
                            }
                          >
                            <UserCheck className="mr-2 h-4 w-4" /> Activate
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              setStatus.mutate(
                                { id: u.id, status: "suspended" },
                                { onSuccess: () => toast.success("Suspended") },
                              )
                            }
                          >
                            <UserX className="mr-2 h-4 w-4" /> Suspend
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              setStatus.mutate(
                                { id: u.id, status: "banned" },
                                { onSuccess: () => toast.success("Banned") },
                              )
                            }
                          >
                            <Ban className="mr-2 h-4 w-4" /> Ban
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel>Roles</DropdownMenuLabel>
                          {isAdmin ? (
                            <DropdownMenuItem
                              onClick={() =>
                                revoke.mutate(
                                  { userId: u.id, role: "admin" },
                                  { onSuccess: () => toast.success("Admin removed") },
                                )
                              }
                            >
                              <ShieldOff className="mr-2 h-4 w-4" /> Remove admin
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onClick={() =>
                                grant.mutate(
                                  { userId: u.id, role: "admin" },
                                  { onSuccess: () => toast.success("Promoted to admin") },
                                )
                              }
                            >
                              <Shield className="mr-2 h-4 w-4" /> Promote to admin
                            </DropdownMenuItem>
                          )}
                          {["staff_admin", "finance", "support", "kyc_officer", "moderator"].map((r) => (
                            <DropdownMenuItem
                              key={r}
                              onClick={() => {
                                const has = rolesByUser.get(u.id)?.has(r);
                                if (has) {
                                  revoke.mutate(
                                    { userId: u.id, role: r },
                                    { onSuccess: () => toast.success(`Removed ${r}`), onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to remove role") },
                                  );
                                } else {
                                  grant.mutate(
                                    { userId: u.id, role: r },
                                    { onSuccess: () => toast.success(`Granted ${r}`), onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to grant role") },
                                  );
                                }
                              }}
                            >
                              {rolesByUser.get(u.id)?.has(r) ? (
                                <ShieldOff className="mr-2 h-4 w-4" />
                              ) : (
                                <Shield className="mr-2 h-4 w-4" />
                              )}
                              {rolesByUser.get(u.id)?.has(r) ? "Remove" : "Grant"} {r}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })}
              {!isLoading && !isError && !rolesError && (users ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No users match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
          {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <form onSubmit={async (e) => { e.preventDefault(); try { await saveIdentity({ data: { userId: editUser.id, fullName: editUser.fullName, phone: editUser.phone, country: editUser.country } }); toast.success("User identity updated"); setEditUser(null); qc.invalidateQueries({ queryKey: ["admin"] }); } catch (err) { toast.error(err instanceof Error ? err.message : "Failed to update"); } }} className="liquid-glass w-full max-w-md space-y-4 rounded-3xl p-6 shadow-2xl">
            <h3 className="font-display text-lg font-extrabold">Edit User Identity &amp; Origin</h3>
            <div className="space-y-3">
              <div><label className="text-xs font-bold">Full Name</label><input className="mt-1 flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={editUser.fullName} onChange={(e) => setEditUser({ ...editUser, fullName: e.target.value })} required /></div>
              <div><label className="text-xs font-bold">Phone Number</label><input className="mt-1 flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={editUser.phone} onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })} /></div>
              <div><label className="text-xs font-bold">Signup Country</label><select className="mt-1 flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={editUser.country} onChange={(e) => setEditUser({ ...editUser, country: e.target.value })}><option value="NG">Nigeria (NG)</option><option value="GH">Ghana (GH)</option><option value="KE">Kenya (KE)</option><option value="ZA">South Africa (ZA)</option><option value="CI">Côte d&apos;Ivoire (CI)</option></select></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setEditUser(null)}>Cancel</Button>
              <Button type="submit" variant="gold" className="rounded-full font-bold">Save Identity</Button>
            </div>
          </form>
        </div>
      )}</div>
  );
}
