// Tiny i18n: t(key, params). Plural forms via key_one / key_other when params.n is given (Intl.PluralRules).
// Numbers in params get the language's decimal separator. Add a language = add a dictionary below; the test checks every language has every English key.
import { decimal } from './units.js';
export const LANGS = { en: 'English', pt: 'Português' };

const en = {
  nav_all: 'All tools', nav_source: 'Source',
  title: 'Deload Planner', title_sub: 'for Hevy',
  subtitle: 'Know when to deload, and how.',
  demo: 'Demo',
  connect_hevy: 'Connect with Hevy', oauth_hint: 'Your data stays in this browser. Nothing is written to Hevy unless you press Save.',
  use_key: 'Or use a personal API key (Hevy Pro)', connected_as: 'Connected as {name}', disconnect: 'Disconnect', reload_data: 'Reload my data',
  oauth_denied: 'Connection cancelled on Hevy.', oauth_err: 'Could not finish connecting to Hevy. Please try again.', oauth_state: 'The sign-in could not be verified. Please try again.', oauth_session: 'Your Hevy session ended. Connect again.',
  key_ph: 'Hevy API key (Pro)', connect: 'Connect & analyze', conn_settings: 'Connection settings',
  proxy_ph: 'Proxy URL (optional)', proxy_same: 'Not needed: this site proxies the Hevy API',
  proxy_hint: 'Only if your browser blocks direct calls to the Hevy API. The key stays in this tab’s memory.',
  paste_w_ph: 'Workouts JSON (array or {workouts:[…]}), optional', paste_r_ph: 'Routine JSON (one object with exercises)', use_pasted: 'Use pasted data',

  reduce_sets: 'Reduce sets', round_to: 'Round to', auto: 'auto', units: 'Units', progress: 'Progress', plan_type: 'Plan type', preset: 'How much to cut', language: 'Language',
  preset_light: 'Light', preset_standard: 'Standard', preset_deep: 'Deep',
  blurb_light: 'A short dip. Blocks that still feel good.',
  blurb_standard: 'The usual deload after ~6 hard weeks.',
  blurb_deep: 'Built-up fatigue or poor recovery.',
  recommended_for_you: 'Recommended',
  zone_strength: 'Strength (1-5 reps)', zone_moderate: 'Moderate (6-12 reps)', zone_high: 'High rep (13+ reps)', zone_timed: 'timed',
  z_strength: 'strength', z_moderate: 'moderate', z_high: 'high',
  weight: 'weight', reps: 'reps', same: 'same',
  range_label: 'Analyse the last', range_m_one: '{n} month', range_m_other: '{n} months', range_all: 'All time', range_empty: 'No workouts in this period. Choose a longer one.', range_note: '{w} in range', range_capped: 'latest {w} (the most this page loads)',
  need_q: 'Do you need a deload?', need_empty: 'Load workout history to get a recommendation.',
  rec_yes: 'Deload recommended', rec_no: 'Not yet', verdict_yes: '{preset} deload', verdict_no: 'Keep training',
  lg_volume: 'weekly volume', lg_deload: 'detected deload', lg_current: 'current week', lg_strength: 'strength index',
  warmup: 'Warm-up set', chart_label: 'Weekly training volume with deload weeks and strength trend',
  chart_deload: 'deload', chart_hint: 'Tap a bar to mark a deload week.',
  chart_reset: 'Reset my marks',
  backtest_sum: 'What would it have said in past weeks?', backtest_hint: 'One square per week. Amber = a deload would have been advised.',
  mode_deload: 'Deload week', mode_return: 'Return week',
  return_hint: 'Original sets and reps at 95% of your pre-deload weight.',
  pick_template: 'Pick a template to preview.', th_before: 'Before', th_after: 'After',
  save: 'Save to Hevy', copy: 'Copy JSON', copied: 'Copied.', card: 'Share card',
  saved_one: 'Saved to the “{folder}” folder in Hevy.', saved_all: 'Saved {n} routines to the “{folder}” folder.', saved_one_nofolder: 'Saved to Hevy, outside the “{folder}” folder: it could not be opened.', saved_all_nofolder: 'Saved {n} routines to Hevy, outside the “{folder}” folder: it could not be opened.',
  save_err: '{msg}. Use Copy JSON as a fallback.', folder_name: 'Deload', title_deload: '{name} - Deload ({preset})', title_return: '{name} - Return week',
  notes_deload: 'Deload week. Weights/reps scaled by training zone.', notes_return: 'Return week after a deload. Weights at 95% of pre-deload load.',
  foot_by: 'Made by', foot: 'Not medical advice.', foot_sources: 'Sources and limits',
  st_key: 'Enter your API key first.', st_conn: 'Connecting…', st_loading: 'Loading your workouts… {n}', saving: 'Saving…',
  n_workouts_one: '{n} workout', n_workouts_other: '{n} workouts', n_routines_one: '{n} routine', n_routines_other: '{n} routines',
  err_key: 'Hevy rejected the credentials', err_api: 'Hevy API error {n}', err_cors: 'Could not reach the Hevy API from the browser (likely CORS). Add a proxy URL under Connection settings, or use Paste.', err_net: 'Could not reach Hevy. Check your connection and try again.', err_json: 'That is not valid JSON.', copy_err: 'The browser did not allow copying.',
  r_need_history: 'Need at least 4 weeks of history to personalise.',
  r_block_over_one: '{n} week since your last deload; your usual block is ~{typical}.', r_block_over_other: '{n} weeks since your last deload; your usual block is ~{typical}.',
  r_block_soon_one: '{n} week into a ~{typical}-week block; a deload is coming up.', r_block_soon_other: '{n} weeks into a ~{typical}-week block; a deload is coming up.',
  r_block_ok_one: '{n} week into a ~{typical}-week block.', r_block_ok_other: '{n} weeks into a ~{typical}-week block.',
  r_long_block: 'Over 8 weeks without a deload.',
  r_strength_down: 'Estimated strength is down on {down} of {total} lifts.', r_strength_dip: 'Estimated strength dipped on {down} of {total} lifts.',
  r_rpe_up: 'Effort is up {shift} RPE points on the same lifts (sets are closer to failure).', r_rpe_rise: 'Effort crept up {shift} RPE points on the same lifts.',
  r_volume_ramp: 'Last week’s volume was {pct}% above your recent average.',
  step_connect: 'Connect', step_check: 'Check', step_program: 'Program', step_plan: 'Plan',
  connect_title: 'Connect your Hevy account',
  try_demo: 'Try the demo', other_ways: 'Other ways to load data',
  who_live: 'Connected as {name}', who_demo: 'Demo: sample data', who_paste: 'Showing pasted data', exit_demo: 'Exit demo', start_over: 'Start over',
  show_chart: 'See my training chart', next_due: 'Build my deload plan', next_notdue: 'Plan one anyway', back: 'Back', no_workouts: 'No workouts found in this account yet.',
  program_title: 'What are you training?',
  prog_loose: 'Other routines', prog_recent: 'Recent workouts', prog_recent_sub: 'Base it on something you just did', prog_n: 'Program {n}', prog_empty: 'No routines or workouts found.',
  change_program: 'Change program', cut_title: 'How much to cut?', fine_tune: 'Fine-tune', more_options: 'More options',
  chip_weight: '{p} weight', chip_sets_one: '{d} set', chip_sets_other: '{d} sets',
  save_connect: 'Connect Hevy to save', save_this: 'Save this routine', preset_custom: 'Custom', blurb_custom: 'You choose the cuts. They apply to every lift.', cut_load: 'Load', cut_reps: 'Reps', cut_sets: 'Sets (volume)', cut_none: 'No cut', cut_by_zone: 'Different cuts per rep range', cut_volume: 'Total volume', cut_volume_hint: 'Load × reps × sets. Moving it scales the three cuts below; adjust them to change the mix.', vol_total: 'Total volume', chip_volume: '{p} volume', th_set: 'Set', set_removed: 'removed', save_all_n: 'Save all {n} routines',
  c_title_deload: 'Deload week', c_title_return: 'Return week', c_sub: '{preset}', c_foot: 'hevy.lucafchala.com/deload', c_more: '+{n} more',
};

const pt = {
  nav_all: 'Ferramentas', nav_source: 'Código',
  title: 'Planejador de Deload', title_sub: 'para o Hevy',
  subtitle: 'Saiba quando fazer deload e como.',
  demo: 'Demo',
  connect_hevy: 'Conectar com o Hevy', oauth_hint: 'Seus dados ficam neste navegador. Nada é gravado no Hevy sem você tocar em Salvar.',
  use_key: 'Ou use uma chave de API pessoal (Hevy Pro)', connected_as: 'Conectado como {name}', disconnect: 'Desconectar', reload_data: 'Recarregar meus dados',
  oauth_denied: 'Conexão cancelada no Hevy.', oauth_err: 'Não foi possível concluir a conexão com o Hevy. Tente de novo.', oauth_state: 'Não foi possível verificar o login. Tente de novo.', oauth_session: 'Sua sessão do Hevy terminou. Conecte de novo.',
  key_ph: 'Chave da API do Hevy (Pro)', connect: 'Conectar e analisar', conn_settings: 'Configurações de conexão',
  proxy_ph: 'URL do proxy (opcional)', proxy_same: 'Não é necessário: este site faz proxy da API do Hevy',
  proxy_hint: 'Só se o navegador bloquear chamadas diretas à API do Hevy. A chave fica apenas na memória desta aba.',
  paste_w_ph: 'JSON de treinos (lista ou {workouts:[…]}), opcional', paste_r_ph: 'JSON da rotina (um objeto com exercises)', use_pasted: 'Usar dados colados',

  reduce_sets: 'Reduzir séries', round_to: 'Arredondar para', auto: 'auto', units: 'Unidades', progress: 'Progresso', plan_type: 'Tipo de plano', preset: 'Quanto cortar', language: 'Idioma',
  preset_light: 'Leve', preset_standard: 'Padrão', preset_deep: 'Profundo',
  blurb_light: 'Uma queda curta. Blocos que ainda estão bons.',
  blurb_standard: 'O deload de sempre, após ~6 semanas pesadas.',
  blurb_deep: 'Fadiga acumulada ou recuperação ruim.',
  recommended_for_you: 'Recomendado',
  zone_strength: 'Força (1-5 reps)', zone_moderate: 'Moderado (6-12 reps)', zone_high: 'Muitas reps (13+)', zone_timed: 'tempo',
  z_strength: 'força', z_moderate: 'moderado', z_high: 'alta rep',
  weight: 'carga', reps: 'reps', same: 'igual',
  range_label: 'Analisar os últimos', range_m_one: '{n} mês', range_m_other: '{n} meses', range_all: 'Todo o período', range_empty: 'Nenhum treino neste período. Escolha um maior.', range_note: '{w} no período', range_capped: 'últimos {w} (o máximo que a página carrega)',
  need_q: 'Você precisa de um deload?', need_empty: 'Carregue o histórico de treinos para receber uma recomendação.',
  rec_yes: 'Deload recomendado', rec_no: 'Ainda não', verdict_yes: 'Deload {preset}', verdict_no: 'Continue treinando',
  lg_volume: 'volume semanal', lg_deload: 'deload detectado', lg_current: 'semana atual', lg_strength: 'índice de força',
  warmup: 'Série de aquecimento', chart_label: 'Volume semanal de treino, com semanas de deload e tendência de força',
  chart_deload: 'deload', chart_hint: 'Toque numa barra para marcar uma semana de deload.',
  chart_reset: 'Limpar minhas marcações',
  backtest_sum: 'O que ele teria dito nas semanas passadas?', backtest_hint: 'Um quadrado por semana. Âmbar = teria indicado deload.',
  mode_deload: 'Semana de deload', mode_return: 'Semana de retorno',
  return_hint: 'Séries e reps originais com 95% da carga de antes do deload.',
  pick_template: 'Escolha um modelo para visualizar.', th_before: 'Antes', th_after: 'Depois',
  save: 'Salvar no Hevy', copy: 'Copiar JSON', copied: 'Copiado.', card: 'Compartilhar cartão',
  saved_one: 'Salvo na pasta “{folder}” do Hevy.', saved_all: '{n} rotinas salvas na pasta “{folder}”.', saved_one_nofolder: 'Salvo no Hevy, fora da pasta “{folder}”: não deu para abrir a pasta.', saved_all_nofolder: '{n} rotinas salvas no Hevy, fora da pasta “{folder}”: não deu para abrir a pasta.',
  save_err: '{msg}. Use Copiar JSON como alternativa.', folder_name: 'Deload', title_deload: '{name} - Deload ({preset})', title_return: '{name} - Semana de retorno',
  notes_deload: 'Semana de deload. Cargas/reps ajustadas por zona de treino.', notes_return: 'Semana de retorno após deload. Cargas a 95% do que você usava antes.',
  foot_by: 'Feito por', foot: 'Não é aconselhamento médico.', foot_sources: 'Fontes e limites',
  st_key: 'Informe sua chave da API primeiro.', st_conn: 'Conectando…', st_loading: 'Carregando seus treinos… {n}', saving: 'Salvando…',
  n_workouts_one: '{n} treino', n_workouts_other: '{n} treinos', n_routines_one: '{n} rotina', n_routines_other: '{n} rotinas',
  err_key: 'O Hevy recusou as credenciais', err_api: 'Erro da API do Hevy {n}', err_cors: 'Não foi possível acessar a API do Hevy pelo navegador (provavelmente CORS). Adicione um proxy nas configurações de conexão ou use Colar.', err_net: 'Não foi possível falar com o Hevy. Confira sua conexão e tente de novo.', err_json: 'JSON inválido.', copy_err: 'O navegador não deixou copiar.',
  r_need_history: 'São necessárias pelo menos 4 semanas de histórico para personalizar.',
  r_block_over_one: '{n} semana desde o último deload; seu bloco costuma durar ~{typical}.', r_block_over_other: '{n} semanas desde o último deload; seu bloco costuma durar ~{typical}.',
  r_block_soon_one: '{n} semana de um bloco de ~{typical}; o deload está chegando.', r_block_soon_other: '{n} semanas de um bloco de ~{typical}; o deload está chegando.',
  r_block_ok_one: '{n} semana de um bloco de ~{typical}.', r_block_ok_other: '{n} semanas de um bloco de ~{typical}.',
  r_long_block: 'Mais de 8 semanas sem deload.',
  r_strength_down: 'A força estimada caiu em {down} de {total} exercícios.', r_strength_dip: 'A força estimada oscilou para baixo em {down} de {total} exercícios.',
  r_rpe_up: 'O esforço subiu {shift} pontos de RPE nos mesmos exercícios (séries mais perto da falha).', r_rpe_rise: 'O esforço subiu {shift} pontos de RPE nos mesmos exercícios.',
  r_volume_ramp: 'O volume da semana passada ficou {pct}% acima da sua média recente.',
  step_connect: 'Conectar', step_check: 'Análise', step_program: 'Programa', step_plan: 'Plano',
  connect_title: 'Conecte sua conta do Hevy',
  try_demo: 'Testar a demo', other_ways: 'Outras formas de carregar dados',
  who_live: 'Conectado como {name}', who_demo: 'Demo: dados de exemplo', who_paste: 'Mostrando dados colados', exit_demo: 'Sair da demo', start_over: 'Recomeçar',
  show_chart: 'Ver meu gráfico de treino', next_due: 'Montar meu plano de deload', next_notdue: 'Montar um mesmo assim', back: 'Voltar', no_workouts: 'Nenhum treino encontrado nesta conta ainda.',
  program_title: 'O que você está treinando?',
  prog_loose: 'Outras rotinas', prog_recent: 'Treinos recentes', prog_recent_sub: 'Use como base algo que você acabou de fazer', prog_n: 'Programa {n}', prog_empty: 'Nenhuma rotina ou treino encontrado.',
  change_program: 'Trocar programa', cut_title: 'Quanto cortar?', fine_tune: 'Ajuste fino', more_options: 'Mais opções',
  chip_weight: '{p} carga', chip_sets_one: '{d} série', chip_sets_other: '{d} séries',
  save_connect: 'Conecte o Hevy para salvar', save_this: 'Salvar esta rotina', preset_custom: 'Personalizado', blurb_custom: 'Você escolhe os cortes. Valem para todos os exercícios.', cut_load: 'Carga', cut_reps: 'Repetições', cut_sets: 'Séries (volume)', cut_none: 'Sem corte', cut_by_zone: 'Cortes diferentes por faixa de reps', cut_volume: 'Volume total', cut_volume_hint: 'Carga × reps × séries. Mexer aqui escala os três cortes abaixo; ajuste-os para mudar a mistura.', vol_total: 'Volume total', chip_volume: '{p} volume', th_set: 'Série', set_removed: 'removida', save_all_n: 'Salvar as {n} rotinas',
  c_title_deload: 'Semana de deload', c_title_return: 'Semana de retorno', c_sub: '{preset}', c_foot: 'hevy.lucafchala.com/deload', c_more: '+{n} mais',
};

export const DICT = { en, pt };
let lang = 'en';
export const getLang = () => lang;
export function setLang(l) { lang = DICT[l] ? l : 'en'; return lang; }
export const detectLang = (nav = (typeof navigator !== 'undefined' ? navigator.language : 'en')) => (String(nav).toLowerCase().startsWith('pt') ? 'pt' : 'en');

export function t(key, params = {}, l = lang) {
  let k = key;
  if (params.n !== undefined) {
    const form = new Intl.PluralRules(l).select(params.n) === 'one' ? 'one' : 'other';
    if ((DICT[l] ?? en)[`${key}_${form}`] ?? en[`${key}_${form}`]) k = `${key}_${form}`;
  }
  const s = (DICT[l] ?? en)[k] ?? en[k] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, p) => (params[p] === undefined ? `{${p}}` : typeof params[p] === 'number' ? decimal(params[p], l) : params[p] ?? `{${p}}`));
}

/** Localised text for one analysis reason item ({code, ...params}). */
export const reasonText = (item, l = lang) => t(`r_${item.code}`, item, l);
