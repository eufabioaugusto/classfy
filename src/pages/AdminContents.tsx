import { useAuth } from "@/contexts/AuthContext";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "@/components/AdminLayout";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { CheckCircle, XCircle, Clock, Video, Music, Film, Eye, Bot } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FeaturedBadge } from "@/components/FeaturedBadge";
import { GlobalLoader } from "@/components/GlobalLoader";
import { ContentAnalysisModal } from "@/components/ContentAnalysisModal";

import { moderationErrorMessage } from "@/lib/studio/moderationError";

interface Content {
  id: string;
  source_id: string;
  submission_id?: string;
  is_revision?: boolean;
  content_type: "aula" | "short" | "podcast" | "curso" | "live";
  title: string;
  description: string | null;
  thumbnail_url: string;
  status: string;
  created_at: string;
  creator_id: string;
  creator: { display_name: string; avatar_url: string | null };
  item_type: 'content' | 'course';
}

export default function AdminContents() {
  const { user, role, loading } = useAuth();
  const [contents, setContents] = useState<Content[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [decision, setDecision] = useState<{ approve: boolean; items: Content[] } | null>(null);
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState("");
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState("");
  const staged = import.meta.env.MODE === "staging" && decision?.approve &&
    decision.items.length === 1 && !decision.items[0].is_revision;
  const [selectedContents, setSelectedContents] = useState<Set<string>>(new Set());
  const [analysisModal, setAnalysisModal] = useState<{ open: boolean; contentId: string; contentTitle: string } | null>(null);

  useEffect(() => { if (user && role === 'admin') fetchPendingContents(); }, [user, role]);

  const fetchPendingContents = async () => {
    try {
      // Fetch pending contents
      const { data: contentsData, error: contentsError } = await supabase
        .from('contents')
        .select(`id, content_type, title, description, thumbnail_url, status, created_at, creator_id, creator:profiles!creator_id(display_name, avatar_url)`)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      
      if (contentsError) throw contentsError;

      // Fetch pending courses
      const { data: coursesData, error: coursesError } = await supabase
        .from('courses')
        .select(`id, title, description, thumbnail_url, status, created_at, creator_id, creator:profiles!creator_id(display_name, avatar_url)`)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      
      if (coursesError) throw coursesError;

      const { data: submissionsData, error: submissionsError } = await (supabase as any)
        .from('publication_submissions')
        .select(`id, kind, source_type, source_id, snapshot, created_at, owner_id, creator:profiles!owner_id(display_name, avatar_url)`)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (submissionsError) throw submissionsError;

      // Conteúdos novos já aparecem nas tabelas atuais. A submissão separada só
      // entra na fila quando representa uma revisão de algo que continua publicado.
      const pendingSourceIds = new Set([
        ...(contentsData || []).map((item) => item.id),
        ...(coursesData || []).map((item) => item.id),
      ]);
      const formattedContents = (contentsData || []).map(c => ({ ...c, source_id: c.id, item_type: 'content' as const }));
      const formattedCourses = (coursesData || []).map(c => ({ 
        ...c, 
        source_id: c.id,
        content_type: 'curso' as const,
        item_type: 'course' as const 
      }));
      const formattedRevisions = (submissionsData || [])
        .filter((submission: any) => submission.source_id && !pendingSourceIds.has(submission.source_id))
        .map((submission: any) => ({
          id: submission.id,
          source_id: submission.source_id,
          submission_id: submission.id,
          is_revision: true,
          content_type: submission.kind,
          title: submission.snapshot?.title || 'Revisão sem título',
          description: submission.snapshot?.description || null,
          thumbnail_url: submission.snapshot?.thumbnailUrl || '',
          status: 'pending',
          created_at: submission.created_at,
          creator_id: submission.owner_id,
          creator: submission.creator,
          item_type: submission.source_type,
        }));
      
      const allItems = [...formattedContents, ...formattedCourses, ...formattedRevisions]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setContents(allItems);
    } catch (error: any) {
      toast.error(error.message || "Erro ao carregar conteúdos");
    } finally {
      setLoadingData(false);
    }
  };

  const openDecision = (approve: boolean, id?: string) => {
    const items = contents.filter(item => id ? item.id === id : selectedContents.has(item.id));
    if (!items.length) return;
    setReason("");
    setKind("");
    setFailure("");
    setDecision({ approve, items });
  };

  const submitDecision = async () => {
    if (!decision || processing || !(staged ? kind : reason.trim())) return;
    setProcessing(true);
    setFailure("");
    const { approve, items } = decision;
    const processed = new Set<string>();
    try {
      for (const item of items) {
        const { error } = staged
          ? await supabase.rpc("classfy_approve_piece", { p_piece: item.source_id, p_kind: kind })
          : await supabase.functions.invoke(approve ? "approve-content" : "reject-content", {
              body: {
                contentId: item.source_id,
                submissionId: item.submission_id,
                itemType: item.item_type,
                reason: reason.trim(),
              },
            });
        if (error) throw error;
        processed.add(item.id);
      }
      setDecision(null);
      toast.success(approve ? "Aprovação concluída." : "Reprovação concluída.");
    } catch (error) {
      const message = await moderationErrorMessage(error, "Não foi possível concluir a análise.");
      setFailure(processed.size ? `${processed.size} de ${items.length} concluídos. ${message}` : message);
      setDecision({ approve, items: items.filter(item => !processed.has(item.id)) });
    } finally {
      setSelectedContents(previous => new Set([...previous].filter(id => !processed.has(id))));
      await fetchPendingContents();
      setProcessing(false);
    }
  };

  const toggleSelection = (contentId: string) => {
    setSelectedContents(prev => { const newSet = new Set(prev); if (newSet.has(contentId)) newSet.delete(contentId); else newSet.add(contentId); return newSet; });
  };

  const toggleSelectAll = () => {
    if (selectedContents.size === contents.length) setSelectedContents(new Set()); else setSelectedContents(new Set(contents.map(c => c.id)));
  };

  const getContentTypeIcon = (type: string) => {
    switch (type) {
      case 'aula': return <Video className="h-4 w-4" />;
      case 'podcast': return <Music className="h-4 w-4" />;
      case 'short': return <Film className="h-4 w-4" />;
      case 'curso': return <Video className="h-4 w-4" />;
      default: return null;
    }
  };

  if (loading) return <GlobalLoader />;
  if (!user || role !== 'admin') return <Navigate to="/" replace />;

  return (
    <AdminLayout title="Conteúdos">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-muted-foreground">{contents.length} conteúdo{contents.length !== 1 ? 's' : ''} aguardando aprovação</p>
          </div>
          {selectedContents.size > 0 && (
            <div className="flex gap-2">
              <Button variant="default" onClick={() => openDecision(true)}>
                <CheckCircle className="h-4 w-4 mr-2" />
                Aprovar Selecionados ({selectedContents.size})
              </Button>
              <Button variant="destructive" onClick={() => openDecision(false)}>
                <XCircle className="h-4 w-4 mr-2" />
                Reprovar Selecionados ({selectedContents.size})
              </Button>
            </div>
          )}
        </div>

        {loadingData ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : contents.length === 0 ? (
          <div className="text-center py-12">
            <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2">Nenhum conteúdo pendente</h3>
          </div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox checked={selectedContents.size === contents.length} onCheckedChange={toggleSelectAll} />
                  </TableHead>
                  <TableHead>Conteúdo</TableHead>
                  <TableHead>Creator</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contents.map((content) => (
                  <TableRow key={content.id}>
                    <TableCell>
                      <Checkbox checked={selectedContents.has(content.id)} onCheckedChange={() => toggleSelection(content.id)} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <img src={content.thumbnail_url} alt={content.title} className="h-16 w-24 object-cover rounded" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{content.title}</p>
                          <p className="text-sm text-muted-foreground line-clamp-2 max-w-md">{content.description || 'Sem descrição'}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="flex items-center gap-1">
                              {getContentTypeIcon(content.content_type)}
                              {content.content_type}
                            </Badge>
                            {content.is_revision && <Badge variant="secondary">Nova versão</Badge>}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={content.creator.avatar_url || undefined} />
                          <AvatarFallback>{content.creator.display_name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm flex items-center gap-1">
                          {content.creator.display_name}
                          <FeaturedBadge creatorId={content.creator_id} size="sm" />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">{new Date(content.created_at).toLocaleDateString('pt-BR')}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => window.open(`/watch/${content.source_id}${content.item_type === 'course' ? '?type=course' : ''}`, '_blank')}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        {content.item_type === 'content' && !content.is_revision && (
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => setAnalysisModal({ open: true, contentId: content.id, contentTitle: content.title })}
                            className="gap-1"
                          >
                            <Bot className="h-4 w-4" />
                            Analisar
                          </Button>
                        )}
                        <Button variant="default" size="sm" onClick={() => openDecision(true, content.id)} disabled={processing}>
                          <CheckCircle className="h-4 w-4 mr-1" />
                          Aprovar
                        </Button>
                        <Button variant="destructive" size="sm" onClick={() => openDecision(false, content.id)} disabled={processing}>
                          <XCircle className="h-4 w-4 mr-1" />
                          Reprovar
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={Boolean(decision)} onOpenChange={open => { if (!open && !processing) setDecision(null); }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{decision?.approve ? "Aprovar" : "Reprovar"} {decision?.items.length === 1 ? "este conteúdo?" : `${decision?.items.length} conteúdos?`}</DialogTitle>
            <DialogDescription className="break-words">
              {decision?.items.length === 1 ? decision.items[0].title : "A decisão vale para todos os itens selecionados."}
            </DialogDescription>
          </DialogHeader>
          {staged ? (
            <select aria-label="Etapa da peça" className="rounded-lg border bg-background p-3"
              value={kind} onChange={event => setKind(event.target.value)} disabled={processing}>
              <option value="">Selecione a etapa da peça</option>
              <option value="episode">Episódio-teste</option>
              <option value="probation">Probação</option>
              <option value="long">Peça longa</option>
            </select>
          ) : (
            <label className="grid gap-2 text-sm font-medium">
              Motivo da {decision?.approve ? "aprovação" : "reprovação"}
              <Textarea autoFocus required value={reason} disabled={processing}
                onChange={event => setReason(event.target.value)} placeholder="Informe o motivo para a auditoria" />
            </label>
          )}
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={processing} onClick={() => setDecision(null)}>Cancelar</Button>
            <Button variant={decision?.approve ? "default" : "destructive"}
              disabled={processing || !(staged ? kind : reason.trim())} onClick={submitDecision}>
              {processing ? "Processando…" : decision?.approve ? "Confirmar aprovação" : "Confirmar reprovação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Analysis Modal */}
      {analysisModal && (
        <ContentAnalysisModal
          open={analysisModal.open}
          onOpenChange={(open) => !open && setAnalysisModal(null)}
          contentId={analysisModal.contentId}
          contentTitle={analysisModal.contentTitle}
          onApprove={() => openDecision(true, analysisModal.contentId)}
          onReject={() => openDecision(false, analysisModal.contentId)}
        />
      )}
    </AdminLayout>
  );
}
