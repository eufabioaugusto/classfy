import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Search, Shield, Crown, UserPlus, User as UserIcon } from "lucide-react";
import { officialPlans, planTitle } from "@/config/officialPlans";
import { PlanCrown } from "@/components/plans/PlanCrown";

interface UserData {
  id: string;
  display_name: string;
  avatar_url: string | null;
  plan: string;
  activeSubscription?: boolean;
  creator_status: string;
  created_at: string;
  user_roles: Array<{ role: string }>;
  wallets: Array<{ balance: number; total_earned: number }> | null;
}

export default function AdminUsers() {
  const { role, user: currentUser, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserData[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null);
  const [newRole, setNewRole] = useState<string>("");
  const [newPlan, setNewPlan] = useState<string>("");
  const [changeReason, setChangeReason] = useState("");
  const [walletAdjustment, setWalletAdjustment] = useState("");
  const [processing, setProcessing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] = useState<"user" | "creator" | "admin">("user");
  const [createPlan, setCreatePlan] = useState<"free" | "standard" | "pro" | "premium">("free");
  const [createReason, setCreateReason] = useState("");
  const [createWalletAdjustment, setCreateWalletAdjustment] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (role === "admin") {
      fetchUsers();
    }
  }, [role]);

  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          *,
          user_roles(role),
          wallets(balance, total_earned)
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      const memberships = await supabase.rpc("admin_active_plans");
      if (memberships.error) throw memberships.error;
      const plans = new Map(memberships.data.map(row => [row.user_id, row.plan]));
      setUsers(data.map(user => ({
        ...user,
        wallets: Array.isArray(user.wallets) ? user.wallets : user.wallets ? [user.wallets] : null,
        activeSubscription: plans.has(user.id),
        plan: plans.get(user.id) ?? (user.plan_expires_at && Date.parse(user.plan_expires_at) <= Date.now() ? "free" : user.plan),
      })));
    } catch (error: any) {
      toast({
        title: "Erro ao carregar usuários",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveChanges = async () => {
    if (!selectedUser || !changeReason.trim()) {
      toast({ title: "Informe o motivo da alteração", variant: "destructive" });
      return;
    }
    setProcessing(true);

    try {
      if (!newRole && !newPlan) {
        toast({ title: "Selecione uma nova função ou plano", variant: "destructive" });
        return;
      }
      const effectivePlan = (selectedUser.activeSubscription || newPlan === selectedUser.plan ? "" : newPlan) as "free" | "standard" | "pro" | "premium" | "";
      const { error: accessError } = await supabase.rpc("admin_update_user_access_v1", {
        p_user_id: selectedUser.id,
        p_role: (newRole === getPrimaryRole(selectedUser.user_roles) ? null : newRole || null) as "user" | "creator" | "admin" | null,
        p_plan: effectivePlan || null,
        p_plan_expires_at: !effectivePlan || effectivePlan === "free" ? null : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        p_reason: changeReason.trim(),
      });
      if (accessError) throw accessError;
      if (currentUser?.id === selectedUser.id) await refreshProfile();

      toast({
        title: "Usuário atualizado!",
        description: `${selectedUser.display_name} foi atualizado com sucesso.`,
      });

      setSelectedUser(null);
      setNewRole("");
      setNewPlan("");
      setChangeReason("");
      fetchUsers();
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar usuário",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleWalletAdjustment = async () => {
    if (!selectedUser || !changeReason.trim()) return;
    const amount = Number(walletAdjustment.replace(",", "."));
    if (!Number.isFinite(amount) || amount === 0) {
      toast({ title: "Informe um ajuste diferente de zero", variant: "destructive" });
      return;
    }
    setProcessing(true);
    try {
      const { data, error } = await supabase.rpc("adjust_wallet_v1", {
        p_user_id: selectedUser.id,
        p_amount: amount,
        p_reason: changeReason.trim(),
      });
      if (error) throw error;
      toast({ title: "Carteira ajustada", description: `Novo saldo: R$ ${Number((data as any)?.new_balance || 0).toFixed(2)}` });
      setWalletAdjustment("");
      setChangeReason("");
      setSelectedUser(null);
      await fetchUsers();
    } catch (error: any) {
      toast({ title: "Erro ao ajustar carteira", description: error.message, variant: "destructive" });
    } finally {
      setProcessing(false);
    }
  };

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const displayName = createName.trim();
    const email = createEmail.trim().toLowerCase();
    if (displayName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast({ title: "Informe nome e email válidos", variant: "destructive" });
      return;
    }
    const walletAdjustment = createWalletAdjustment.trim() === "" ? 0 : Number(createWalletAdjustment.replace(",", "."));
    if (!createReason.trim() || !Number.isFinite(walletAdjustment) || Math.abs(walletAdjustment) > 100000 || Math.abs(walletAdjustment * 100 - Math.round(walletAdjustment * 100)) > 0.000001) {
      toast({ title: "Informe o motivo e um ajuste válido de até R$ 100.000,00", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-invite-user", {
        body: { displayName, email, role: createRole, plan: createPlan, reason: createReason.trim(), walletAdjustment },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Não foi possível enviar o convite.");
      toast({
        title: "Usuário criado e convite enviado",
        description: `Enviamos para ${email} um link para definir a senha.`,
      });
      setCreateOpen(false);
      setCreateName("");
      setCreateEmail("");
      setCreateRole("user");
      setCreatePlan("free");
      setCreateReason("");
      setCreateWalletAdjustment("");
      await fetchUsers();
    } catch (error: any) {
      let message = error.message || "Tente novamente.";
      let userCreated = false;
      if (error.context instanceof Response) {
        const response = await error.context.json().catch(() => null);
        message = response?.error || message;
        userCreated = response?.userCreated === true;
      }
      toast({ title: userCreated ? "Usuário criado parcialmente" : "Não foi possível criar o usuário", description: message, variant: "destructive" });
      if (userCreated) {
        setCreateOpen(false);
        await fetchUsers();
      }
    } finally {
      setCreating(false);
    }
  };

  const getPrimaryRole = (userRoles: Array<{ role: string }>) => {
    if (userRoles.some(({ role }) => role === "admin")) return "admin";
    if (userRoles.some(({ role }) => role === "creator")) return "creator";
    return "user";
  };

  const getRoleBadge = (userRoles: Array<{ role: string }>) => {
    switch (getPrimaryRole(userRoles)) {
      case "admin":
        return (
          <Badge className="bg-red-500">
            <Crown className="w-3 h-3 mr-1" />
            Admin
          </Badge>
        );
      case "creator":
        return (
          <Badge className="bg-purple-500">
            <Shield className="w-3 h-3 mr-1" />
            Creator
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary">
            <UserIcon className="w-3 h-3 mr-1" />
            User
          </Badge>
        );
    }
  };

  const getPlanBadge = (plan: string) => {
    const colors = {
      free: "bg-gray-500",
      standard: "bg-gray-100 text-gray-950 hover:bg-gray-100 [--standard-crown:#18191d]",
      pro: "border border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-50",
      premium: "border border-rose-200 bg-rose-50 text-rose-950 hover:bg-rose-50",
    };

    if (plan === "fundador") plan = "standard";
    if (plan === "plus") plan = "pro";
    return (
      <Badge className={colors[plan as keyof typeof colors] || "bg-gray-500"}>
        {plan !== "free" && <PlanCrown plan={plan} className="mr-1 h-3.5 w-3.5" />}
        {planTitle(plan)}
      </Badge>
    );
  };

  const filteredUsers = users.filter((user) =>
    user.display_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (role !== 'admin') return <Navigate to="/" replace />;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin">
          <Users className="w-12 h-12 text-accent" />
        </div>
      </div>
    );
  }

  return (
    <AdminLayout title="Usuários">
      <div className="container mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Gerenciar usuários</h1>
          <p className="text-sm text-muted-foreground">Cadastre usuários por convite e gerencie o acesso existente.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <UserPlus className="h-4 w-4" /> Criar usuário
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total de Usuários</p>
              <p className="text-3xl font-bold">{users.length}</p>
            </div>
            <Users className="w-10 h-10 text-muted-foreground" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Creators</p>
              <p className="text-3xl font-bold">
                {users.filter((u) => u.user_roles.some(r => r.role === "creator")).length}
              </p>
            </div>
            <Shield className="w-10 h-10 text-purple-500" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Admins</p>
              <p className="text-3xl font-bold">
                {users.filter((u) => getPrimaryRole(u.user_roles) === "admin").length}
              </p>
            </div>
            <Crown className="w-10 h-10 text-red-500" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Planos Premium</p>
              <p className="text-3xl font-bold">
                {users.filter((u) => u.plan === "premium").length}
              </p>
            </div>
            <PlanCrown plan="premium" className="w-10 h-10" />
          </div>
        </Card>
      </div>

      {/* Search */}
      <Card className="p-4">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-muted-foreground" />
          <Input
            placeholder="Buscar usuário por nome..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="border-0 focus-visible:ring-0"
          />
        </div>
      </Card>

      {/* Users Table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuário</TableHead>
              <TableHead>Função</TableHead>
              <TableHead>Plano</TableHead>
              <TableHead>Status Creator</TableHead>
              <TableHead>Saldo</TableHead>
              <TableHead>Total Ganho</TableHead>
              <TableHead>Cadastro</TableHead>
              <TableHead>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  Nenhum usuário encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-3">
                      {user.avatar_url ? (
                        <img
                          src={user.avatar_url}
                          alt={user.display_name}
                          className="w-8 h-8 rounded-full"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                          <UserIcon className="w-4 h-4" />
                        </div>
                      )}
                      <span>{user.display_name}</span>
                    </div>
                  </TableCell>
                  <TableCell>{getRoleBadge(user.user_roles)}</TableCell>
                  <TableCell>{getPlanBadge(user.plan)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        user.creator_status === "approved"
                          ? "default"
                          : user.creator_status === "pending"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {user.creator_status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    R$ {user.wallets?.[0]?.balance?.toFixed(2) || "0.00"}
                  </TableCell>
                  <TableCell>
                    R$ {user.wallets?.[0]?.total_earned?.toFixed(2) || "0.00"}
                  </TableCell>
                  <TableCell>
                    {new Date(user.created_at).toLocaleDateString("pt-BR")}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedUser(user);
                        setNewRole(getPrimaryRole(user.user_roles));
                        setNewPlan(user.activeSubscription ? "" : user.plan || "free");
                      }}
                    >
                      Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Edit User Dialog */}
      <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
            <DialogDescription>
              Altere a função ou plano de {selectedUser?.display_name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label>Função Atual</Label>
              <div>{getRoleBadge(selectedUser?.user_roles || [])}</div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-reason">Motivo da alteração</Label>
              <Input id="change-reason" value={changeReason} onChange={(event) => setChangeReason(event.target.value)} placeholder="Obrigatório para auditoria" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">Nova Função</Label>
              <Select value={newRole} onValueChange={setNewRole}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma função" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="creator">Creator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Plano Atual</Label>
              <div>{getPlanBadge(selectedUser?.plan || "free")}</div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="plan">Novo Plano</Label>
              <Select value={newPlan} onValueChange={setNewPlan} disabled={selectedUser?.activeSubscription}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um plano" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  {officialPlans.map(({ id, title }) => (
                    <SelectItem key={id} value={id === "plus" ? "pro" : id}>{title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedUser?.activeSubscription ? "Plano gerenciado pela assinatura ativa." : "Os planos pagos concedidos aqui têm validade de 1 ano."}
              </p>
            </div>

            <div className="space-y-2 border-t pt-4">
              <Label htmlFor="wallet-adjustment">Ajuste manual da carteira (R$)</Label>
              <div className="flex gap-2">
                <Input id="wallet-adjustment" type="number" step="0.01" value={walletAdjustment}
                  onChange={(event) => setWalletAdjustment(event.target.value)} placeholder="Ex.: 25 ou -10" />
                <Button type="button" variant="outline" onClick={handleWalletAdjustment}
                  disabled={processing || !changeReason.trim() || !walletAdjustment}>Aplicar ajuste</Button>
              </div>
              <p className="text-xs text-muted-foreground">Cria lançamento no ledger e exige o motivo informado acima.</p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setSelectedUser(null);
                setNewRole("");
                setNewPlan("");
                setChangeReason("");
                setWalletAdjustment("");
              }}
              disabled={processing}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveChanges} disabled={processing || !changeReason.trim() || (newRole === getPrimaryRole(selectedUser?.user_roles ?? []) && (!newPlan || newPlan === selectedUser?.plan))}>
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={(open) => { if (!creating) setCreateOpen(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Criar usuário</DialogTitle>
            <DialogDescription>
              Configure o acesso inicial. A pessoa receberá um convite para definir a própria senha.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="create-user-name">Nome</Label>
              <Input id="create-user-name" value={createName} onChange={(event) => setCreateName(event.target.value)}
                minLength={2} maxLength={120} autoComplete="name" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-user-email">Email</Label>
              <Input id="create-user-email" type="email" value={createEmail} onChange={(event) => setCreateEmail(event.target.value)}
                autoComplete="email" maxLength={254} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-user-reason">Motivo do cadastro</Label>
              <Input id="create-user-reason" value={createReason} onChange={(event) => setCreateReason(event.target.value)}
                placeholder="Obrigatório para auditoria" maxLength={500} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-user-role">Função inicial</Label>
              <Select value={createRole} onValueChange={(value: "user" | "creator" | "admin") => setCreateRole(value)}>
                <SelectTrigger id="create-user-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="creator">Creator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-user-plan">Plano inicial</Label>
              <Select value={createPlan} onValueChange={(value: "free" | "standard" | "pro" | "premium") => setCreatePlan(value)}>
                <SelectTrigger id="create-user-plan"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  {officialPlans.map(({ id, title }) => (
                    <SelectItem key={id} value={id === "plus" ? "pro" : id}>{title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Os planos pagos concedidos aqui têm validade de 1 ano.</p>
            </div>
            <div className="space-y-2 border-t pt-4">
              <Label htmlFor="create-user-wallet">Ajuste inicial da carteira (R$)</Label>
              <Input id="create-user-wallet" type="number" step="0.01" min="-100000" max="100000"
                value={createWalletAdjustment} onChange={(event) => setCreateWalletAdjustment(event.target.value)} placeholder="Opcional · ex.: 25 ou -10" />
              <p className="text-xs text-muted-foreground">Se informado, cria um lançamento auditado na carteira.</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>Cancelar</Button>
              <Button type="submit" disabled={creating || createName.trim().length < 2 || !createEmail.trim() || !createReason.trim()}>
                {creating ? "Enviando convite..." : "Criar e enviar convite"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </div>
    </AdminLayout>
  );
}
