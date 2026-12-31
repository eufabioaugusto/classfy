import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyStudioEditing, withStudioTakes, type StudioProject } from '../../../../shared/studio';
import { rememberStudioProjectPhoneTake } from '@/lib/studio/editor/recordingSetupPreferences';
import { StudioProjectsWorkspace } from './StudioProjectsWorkspace';
import { StudioNavigation } from '../StudioNavigation';
const storage = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), save: vi.fn(), duplicate: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/studio/editor/storage', () => ({ listProjects: storage.list, createProject: storage.create, saveProject: storage.save, duplicateProject: storage.duplicate, deleteProject: storage.remove, getAsset: vi.fn(async () => null) }));
let host: HTMLDivElement, root: Root;
function fixture(owner = 'owner', id = 'project', title = 'Aula local'): StudioProject { return withStudioTakes({ version: 2, id, ownerId: owner, kind: 'aula', title, description: '', objective: '', audience: '', script: '', tags: [], visibility: 'free', price: '0', editing: emptyStudioEditing('aula'), revision: 0, state: 'draft', progress: 0, createdAt: '2026-10-11', updatedAt: '2026-10-11' }); }
function Location() { const location = useLocation(); return <output data-location>{location.pathname}{location.search}</output>; }
async function mount(owner = 'owner') { await act(async () => root.render(<MemoryRouter initialEntries={['/studio/projects']}><StudioProjectsWorkspace key={owner} owner={owner} /><Location /></MemoryRouter>)); }
async function click(label: string) { const element = Array.from(document.body.querySelectorAll('button')).find(button => button.textContent?.trim() === label || button.getAttribute('aria-label') === label); expect(element, label).toBeTruthy(); await act(async () => element!.click()); }
async function input(element: HTMLInputElement, value: string) { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); }); }
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  storage.list.mockReset().mockImplementation(async (owner: string) => [fixture(owner)]); storage.create.mockReset(); storage.save.mockReset().mockResolvedValue(fixture()); storage.duplicate.mockReset().mockResolvedValue(fixture('owner', 'copy', 'Aula local (cópia)')); storage.remove.mockReset().mockResolvedValue(undefined);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });
describe('galeria desktop de projetos reais', () => {
  it('separa a gravação nova de um rascunho com original pendente no iPhone', async () => {
    rememberStudioProjectPhoneTake('owner', 'project', 'phone-take');
    try {
      await mount();
      expect(host.textContent).toContain('Original no iPhone');
      await click('Continuar gravação de Aula local');
      expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record?project=project');
      await click('Gravar');
      expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record');
    } finally { localStorage.removeItem('classfy-studio-phone-takes-v1:owner:project'); }
  });
  it('hold abre o mesmo menu de opções e suprime navegação no click seguinte', async () => {
    vi.useFakeTimers(); await mount(); const card = host.querySelector('[aria-label="Editar Aula local"]')!;
    await act(async () => { card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); vi.advanceTimersByTime(449); }); expect(host.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => vi.advanceTimersByTime(1)); expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Duplicar projeto');
    await act(async () => { card.dispatchEvent(new MouseEvent('pointerup', { bubbles: true })); card.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects');
    await click('Fechar opções'); await click('Opções de Aula local'); expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Duplicar projeto');
  });
  it('renomeia preservando o projeto canônico e exige confirmação específica para excluir', async () => {
    await mount(); await click('Opções de Aula local'); await click('Renomear'); await input(host.querySelector('[role="dialog"] input')!, 'Aula editada'); await click('Salvar nome');
    expect(storage.save).toHaveBeenCalledTimes(1); const saved = storage.save.mock.calls[0][1] as StudioProject; expect(saved.title).toBe('Aula editada'); expect(saved.takes).toEqual([]); expect(saved.editing).toBeDefined();
    await click('Opções de Aula local'); await click('Excluir'); expect(storage.remove).not.toHaveBeenCalled(); await click('Cancelar'); expect(storage.remove).not.toHaveBeenCalled();
    await click('Excluir'); await click('Excluir projeto'); expect(storage.remove.mock.calls).toEqual([['owner', 'project']]);
  });

  it('a exclusão usa o diálogo central; Cancelar e Escape preservam o alvo e devolvem o foco ao menu', async () => {
    await mount(); await click('Opções de Aula local');
    const trigger = Array.from(host.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Excluir')!;
    trigger.focus(); await click('Excluir');
    const dialog = document.querySelector('[role="alertdialog"]')!;
    expect(dialog).toBeTruthy(); expect(dialog.textContent).toContain('Aula local');
    expect(document.activeElement?.textContent).toBe('Cancelar');
    await click('Cancelar'); await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(storage.remove).not.toHaveBeenCalled(); expect(document.activeElement).toBe(trigger);
    trigger.focus(); await click('Excluir');
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(document.querySelector('[role="alertdialog"]')).toBeNull(); expect(storage.remove).not.toHaveBeenCalled();
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Duplicar projeto');
  });
  it('duas confirmações no mesmo frame excluem só o projeto confirmado e bloqueiam novas ações até a escrita', async () => {
    let resolve!: () => void;
    storage.remove.mockImplementation(() => new Promise<void>(accept => { resolve = accept; }));
    await mount(); await click('Opções de Aula local'); await click('Excluir');
    const approve = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')).find(button => button.textContent === "Excluir projeto")!;
    await act(async () => { approve.click(); approve.click(); });
    expect(storage.remove.mock.calls).toEqual([['owner', 'project']]);
    expect((host.querySelector('[aria-label="Editar Aula local"]') as HTMLButtonElement).disabled).toBe(true);
    await click('Gravar'); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects');
    await act(async () => resolve());
    expect(storage.remove).toHaveBeenCalledTimes(1); expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
  it('trocar a conta cancela o diálogo e um botão antigo não apaga dados da conta nova', async () => {
    const renderOwner = async (owner: string) => act(async () => root.render(<MemoryRouter><StudioProjectsWorkspace owner={owner} /><Location /></MemoryRouter>));
    await renderOwner('first'); await click('Opções de Aula local'); await click('Excluir');
    const staleApprove = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')).find(button => button.textContent === "Excluir projeto")!;
    await renderOwner('second'); await act(async () => staleApprove.click());
    expect(storage.remove).not.toHaveBeenCalled(); expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect((host.querySelector('[aria-label="Opções de Aula local"]') as HTMLButtonElement).disabled).toBe(false);
    await click('Opções de Aula local'); await click('Excluir'); await click('Excluir projeto');
    expect(storage.remove.mock.calls).toEqual([['second', 'project']]);
  });
  it('perder visibilidade antes da confirmação ser entregue impede a exclusão', async () => {
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    try {
      await mount(); await click('Opções de Aula local'); await click('Excluir');
      const approve = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')).find(button => button.textContent === "Excluir projeto")!;
      await act(async () => { approve.click(); visibility = 'hidden'; });
      expect(storage.remove).not.toHaveBeenCalled(); expect(host.querySelector('.se-project-card')).toBeTruthy();
    } finally { delete (document as unknown as { visibilityState?: DocumentVisibilityState }).visibilityState; }
  });
  it('a escrita da conta antiga não mantém a galeria nova ocupada nem fecha seu menu', async () => {
    let resolve!: () => void;
    storage.remove.mockImplementationOnce(() => new Promise<void>(accept => { resolve = accept; }));
    const renderOwner = async (owner: string) => act(async () => root.render(<MemoryRouter><StudioProjectsWorkspace owner={owner} /><Location /></MemoryRouter>));
    await renderOwner('first'); await click('Opções de Aula local'); await click('Excluir'); await click('Excluir projeto');
    await renderOwner('second'); await click('Opções de Aula local'); await act(async () => resolve());
    expect(storage.remove.mock.calls).toEqual([['first', 'project']]);
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Duplicar projeto');
    expect((host.querySelector('[aria-label="Opções de Aula local"]') as HTMLButtonElement).disabled).toBe(false);
  });
  it('a duplicação da conta antiga não troca a galeria depois da mudança de conta', async () => {
    let resolve!: () => void; const pending = new Promise<void>(accept => { resolve = accept; }); storage.duplicate.mockReturnValueOnce(pending);
    await mount('first'); await click('Opções de Aula local'); await click('Duplicar projeto'); await mount('second'); await act(async () => resolve());
    expect(storage.duplicate.mock.calls).toEqual([['first', 'project']]); expect(host.querySelectorAll('.se-project-card')).toHaveLength(1); expect(host.querySelector('[role="dialog"]')).toBeNull(); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects');
    await click('Opções de Aula local'); await click('Duplicar projeto'); expect(storage.duplicate.mock.calls[1][0]).toBe('second');
  });
  it('busca local não modifica nem remove os projetos', async () => {
    storage.list.mockResolvedValue([fixture('owner', 'a', 'Iluminação'), fixture('owner', 'b', 'Edição')]); await mount(); await input(host.querySelector('[aria-label="Buscar projetos"]')!, 'ilumina');
    expect(host.querySelectorAll('.se-project-card')).toHaveLength(1); expect(host.querySelector('[aria-label="Editar Iluminação"]')).toBeTruthy(); expect(storage.remove).not.toHaveBeenCalled(); expect(storage.save).not.toHaveBeenCalled();
  });
  it('Gravar abre a captura diretamente sem criar um projeto vazio', async () => {
    await mount(); await click('Gravar');
    expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record');
    expect(storage.create).not.toHaveBeenCalled(); expect(storage.save).not.toHaveBeenCalled();
  });
  it.each([['Aula', 'aula'], ['Short', 'short'], ['Podcast', 'podcast']])('Gravar agora preserva formato %s e título sem criar projeto', async (label, kind) => {
    await mount(); await click('Novo projeto');
    const formatButton = Array.from(host.querySelectorAll('.se-format-grid button')).find(button => button.querySelector('strong')?.textContent === label)!;
    await act(async () => (formatButton as HTMLButtonElement).click());
    await input(host.querySelector('[role="dialog"] input')!, '  Luz & câmera / ação?  '); await click('Gravar agora');
    const destination = host.querySelector('[data-location]')?.textContent;
    expect(destination).toBe(`/studio/record?kind=${kind}&title=${encodeURIComponent('Luz & câmera / ação?')}`);
    expect(storage.create).not.toHaveBeenCalled(); expect(storage.save).not.toHaveBeenCalled();
  });
  it('Abrir editor cria somente o formato e nome escolhidos para importar e editar', async () => {
    storage.create.mockResolvedValue(fixture('owner', 'new-project', 'Meu podcast'));
    await mount(); await click('Novo projeto');
    await act(async () => (Array.from(host.querySelectorAll('.se-format-grid button')).find(button => button.querySelector('strong')?.textContent === 'Podcast') as HTMLButtonElement).click());
    await input(host.querySelector('[role="dialog"] input')!, ' Meu podcast '); await click('Abrir editor');
    expect(storage.create.mock.calls).toEqual([['owner', 'podcast', 'Meu podcast']]);
    expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects/new-project');
  });
  it('estado vazio oferece gravação e importação como escolhas distintas sem escrita automática', async () => {
    storage.list.mockResolvedValue([]); await mount();
    const empty = host.querySelector('.se-empty')!;
    expect(Array.from(empty.querySelectorAll('button')).map(button => button.textContent?.trim())).toEqual(['Gravar', 'Importar e editar']);
    await click('Importar e editar'); expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Novo projeto');
    expect(storage.create).not.toHaveBeenCalled(); await click('Fechar opções');
    await act(async () => (empty.querySelector('button') as HTMLButtonElement).click());
    expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record'); expect(storage.create).not.toHaveBeenCalled();
  });
  it('uma criação pendente bloqueia a captura e não navega depois de trocar de conta', async () => {
    let resolve!: (project: StudioProject) => void;
    storage.create.mockReturnValue(new Promise<StudioProject>(accept => { resolve = accept; }));
    await mount('first'); await click('Novo projeto'); await click('Abrir editor'); await click('Gravar agora'); await click('Gravar');
    expect(storage.create).toHaveBeenCalledTimes(1); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects');
    await mount('second'); await act(async () => resolve(fixture('first', 'first-project')));
    expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/projects');
    await click('Gravar'); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record');
  });
  it('a navegação do Studio oferece Gravar e identifica a rota de captura', async () => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/studio']}><StudioNavigation /><Location /></MemoryRouter>));
    await click('Gravar'); expect(host.querySelector('[data-location]')?.textContent).toBe('/studio/record');
    const button = Array.from(host.querySelectorAll('button')).find(element => element.textContent === 'Gravar')!;
    expect(button.getAttribute('aria-current')).toBe('page');
    expect(Array.from(host.querySelectorAll('[aria-current="page"]')).map(element => element.textContent)).toEqual(['Gravar']);
  });
});
