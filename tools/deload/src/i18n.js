// Tiny i18n: t(key, params). Plural forms via key_one / key_other when params.n is given (Intl.PluralRules).
// Add a language = add a dictionary below; the test checks every language has every English key.
export const LANGS = { en: 'English', pt: 'Português' };

const en = {
  nav_all: 'All tools', nav_source: 'Source',
  title: 'Deload Planner', title_sub: 'for Hevy',
  subtitle: 'Know when to deload, and how. Cuts adapt to how many reps you normally do: low-rep lifts only lose weight.',
  data: 'Data', demo: 'Demo', hevy: 'Hevy', paste: 'Paste',
  demo_hint: 'Synthetic 16-week history so you can try everything without an account.', load_demo: 'Load demo data',
  connect_hevy: 'Connect with Hevy', oauth_hint: 'You approve what is shared on Hevy’s own screen. Your data is analysed in this browser and never stored on a server.',
  use_key: 'Or use a personal API key (Hevy Pro)', connected_as: 'Connected as {name}', disconnect: 'Disconnect', reload_data: 'Reload my data',
  oauth_denied: 'Connection cancelled on Hevy.', oauth_err: 'Could not finish connecting to Hevy. Please try again.', oauth_state: 'The sign-in could not be verified. Please try again.', oauth_session: 'Your Hevy session ended. Connect again.',
  key_ph: 'Hevy API key (Pro)', connect: 'Connect & analyze', conn_settings: 'Connection settings',
  proxy_ph: 'Proxy URL (optional)', proxy_same: 'Not needed: this site proxies the Hevy API',
  proxy_hint: 'Only if your browser blocks direct calls to the Hevy API. The key stays in this tab’s memory.',
  paste_w_ph: 'Workouts JSON (array or {workouts:[…]}), optional', paste_r_ph: 'Routine JSON (one object with exercises)', use_pasted: 'Use pasted data',
  template: 'Template', template_hint: 'The routine (or a recent workout) to turn into a deload.',
  kind_routine: 'Routine', kind_workout: 'Workout',
  style: 'Deload style', reduce_sets: 'Reduce sets', round_to: 'Round to', auto: 'auto', units: 'Units', language: 'Language',
  preset_light: 'Light', preset_standard: 'Standard', preset_deep: 'Deep',
  blurb_light: 'Short fatigue dip, e.g. 4-5 week blocks that still feel good.',
  blurb_standard: 'Default for a scheduled deload after ~6 weeks of hard training.',
  blurb_deep: 'Accumulated fatigue, poor recovery, or returning from a rough patch.',
  recommended_for_you: '(recommended for you)',
  zone_strength: 'Strength (1-5 reps)', zone_moderate: 'Moderate (6-12 reps)', zone_high: 'High rep (13+ reps)', zone_timed: 'timed',
  z_strength: 'strength', z_moderate: 'moderate', z_high: 'high',
  weight: 'weight', reps: 'reps', same: 'same',
  range_label: 'Analyse the last', range_m_one: '{n} month', range_m_other: '{n} months', range_all: 'All time', range_note: '{w} in range',
  need_q: 'Do you need a deload?', need_empty: 'Load workout history to get a recommendation.',
  rec_yes: 'Deload recommended', rec_no: 'Not yet', verdict_yes: '{preset} deload', verdict_no: 'Keep training',
  lg_volume: 'weekly volume', lg_deload: 'detected deload', lg_current: 'current week', lg_strength: 'strength index',
  chart_deload: 'deload', chart_hint: 'Tap a bar to mark or unmark a deload week. The planner learns your block length from these.',
  chart_reset: 'Reset my marks',
  backtest_sum: 'What would it have said in past weeks?', backtest_hint: 'Each square is one week, replayed with only the data available then. Amber = it would have recommended a deload.',
  your_plan: 'Your plan', mode_deload: 'Deload week', mode_return: 'Return week',
  return_hint: 'The week after a deload: original sets and reps, weights at 95% of your pre-deload load. Then resume normal progression. A heuristic, not a published protocol.',
  pick_template: 'Pick a template to preview.', th_exercise: 'Exercise', th_zone: 'Zone', th_before: 'Before', th_after: 'After',
  save: 'Save to Hevy', save_all: 'Save all routines', copy: 'Copy JSON', copied: 'Copied.', card: 'Share card', card_dl: 'Download card',
  saved_one: 'Saved to the “{folder}” folder in Hevy.', saved_all: 'Saved {n} routines to the “{folder}” folder.', need_connect: 'Connect to Hevy to save (demo/paste data: use Copy JSON).',
  save_err: '{msg}. Use Copy JSON as a fallback.', folder_name: 'Deload', title_deload: '{name} - Deload ({preset})', title_return: '{name} - Return week',
  notes_deload: 'Deload week. Weights/reps scaled by training zone.', notes_return: 'Return week after a deload. Weights at 95% of pre-deload load.',
  foot: 'Defaults are a synthesis of deload, tapering and maintenance research, not a prescription.', foot_sources: 'Sources and limits',
  sample_banner: 'Sample data, not yours. Press “Connect with Hevy” in the Data card to see your own analysis.', sample_banner_paste: 'Showing pasted data. Nothing is saved to Hevy.',
  st_demo: 'Demo data loaded.', st_paste: 'Loaded pasted data.', st_key: 'Enter your API key first.', st_conn: 'Connecting…', st_loading: 'Loading {what}… {n}',
  st_loaded: 'Loaded {w} and {r}.', n_workouts_one: '{n} workout', n_workouts_other: '{n} workouts', n_routines_one: '{n} routine', n_routines_other: '{n} routines',
  err_key: 'Hevy rejected the credentials', err_api: 'Hevy API error {n}', err_cors: 'Could not reach the Hevy API from the browser (likely CORS). Add a proxy URL under Connection settings, or use Paste.', err_json: 'That is not valid JSON.',
  r_need_history: 'Need at least 4 weeks of history to personalise.',
  r_block_over_one: '{n} week since your last deload; your usual block is ~{typical}.', r_block_over_other: '{n} weeks since your last deload; your usual block is ~{typical}.',
  r_block_soon_one: '{n} week into a ~{typical}-week block; a deload is coming up.', r_block_soon_other: '{n} weeks into a ~{typical}-week block; a deload is coming up.',
  r_block_ok_one: '{n} week into a ~{typical}-week block.', r_block_ok_other: '{n} weeks into a ~{typical}-week block.',
  r_long_block: 'Over 8 weeks without a deload.',
  r_strength_down: 'Estimated strength is down on {down} of {total} lifts.', r_strength_dip: 'Estimated strength dipped on {down} of {total} lifts.',
  r_rpe_up: 'Effort is up {shift} RPE points on the same lifts (sets are closer to failure).', r_rpe_rise: 'Effort crept up {shift} RPE points on the same lifts.',
  r_volume_ramp: 'Last week’s volume was {pct}% above your recent average.',
  c_title_deload: 'Deload week', c_title_return: 'Return week', c_sub: '{preset}', c_foot: 'hevy.lucafchala.com/deload', c_more: '+{n} more',
};

const pt = {
  nav_all: 'Todas as ferramentas', nav_source: 'Código',
  title: 'Planejador de Deload', title_sub: 'para o Hevy',
  subtitle: 'Saiba quando fazer deload e como. Os cortes se adaptam às suas repetições: exercícios de poucas repetições só perdem carga.',
  data: 'Dados', demo: 'Demo', hevy: 'Hevy', paste: 'Colar',
  demo_hint: 'Histórico sintético de 16 semanas para testar tudo sem conta.', load_demo: 'Carregar dados de demonstração',
  connect_hevy: 'Conectar com o Hevy', oauth_hint: 'Você aprova o que é compartilhado na tela do próprio Hevy. Seus dados são analisados neste navegador e nunca ficam salvos em servidor.',
  use_key: 'Ou use uma chave de API pessoal (Hevy Pro)', connected_as: 'Conectado como {name}', disconnect: 'Desconectar', reload_data: 'Recarregar meus dados',
  oauth_denied: 'Conexão cancelada no Hevy.', oauth_err: 'Não foi possível concluir a conexão com o Hevy. Tente de novo.', oauth_state: 'Não foi possível verificar o login. Tente de novo.', oauth_session: 'Sua sessão do Hevy terminou. Conecte de novo.',
  key_ph: 'Chave da API do Hevy (Pro)', connect: 'Conectar e analisar', conn_settings: 'Configurações de conexão',
  proxy_ph: 'URL do proxy (opcional)', proxy_same: 'Não é necessário: este site faz proxy da API do Hevy',
  proxy_hint: 'Só se o navegador bloquear chamadas diretas à API do Hevy. A chave fica apenas na memória desta aba.',
  paste_w_ph: 'JSON de treinos (lista ou {workouts:[…]}), opcional', paste_r_ph: 'JSON da rotina (um objeto com exercises)', use_pasted: 'Usar dados colados',
  template: 'Modelo', template_hint: 'A rotina (ou um treino recente) que vira deload.',
  kind_routine: 'Rotina', kind_workout: 'Treino',
  style: 'Estilo de deload', reduce_sets: 'Reduzir séries', round_to: 'Arredondar para', auto: 'auto', units: 'Unidades', language: 'Idioma',
  preset_light: 'Leve', preset_standard: 'Padrão', preset_deep: 'Profundo',
  blurb_light: 'Queda curta de fadiga, ex.: blocos de 4-5 semanas que ainda estão bons.',
  blurb_standard: 'Padrão para um deload programado após ~6 semanas de treino pesado.',
  blurb_deep: 'Fadiga acumulada, recuperação ruim ou volta de uma fase difícil.',
  recommended_for_you: '(recomendado para você)',
  zone_strength: 'Força (1-5 reps)', zone_moderate: 'Moderado (6-12 reps)', zone_high: 'Muitas reps (13+)', zone_timed: 'tempo',
  z_strength: 'força', z_moderate: 'moderado', z_high: 'alta rep',
  weight: 'carga', reps: 'reps', same: 'igual',
  range_label: 'Analisar os últimos', range_m_one: '{n} mês', range_m_other: '{n} meses', range_all: 'Todo o período', range_note: '{w} no período',
  need_q: 'Você precisa de um deload?', need_empty: 'Carregue o histórico de treinos para receber uma recomendação.',
  rec_yes: 'Deload recomendado', rec_no: 'Ainda não', verdict_yes: 'Deload {preset}', verdict_no: 'Continue treinando',
  lg_volume: 'volume semanal', lg_deload: 'deload detectado', lg_current: 'semana atual', lg_strength: 'índice de força',
  chart_deload: 'deload', chart_hint: 'Toque numa barra para marcar ou desmarcar uma semana de deload. O planejador aprende o tamanho do seu bloco com isso.',
  chart_reset: 'Limpar minhas marcações',
  backtest_sum: 'O que ele teria dito nas semanas passadas?', backtest_hint: 'Cada quadrado é uma semana, reprocessada só com os dados disponíveis na época. Âmbar = teria recomendado deload.',
  your_plan: 'Seu plano', mode_deload: 'Semana de deload', mode_return: 'Semana de retorno',
  return_hint: 'A semana depois do deload: séries e reps originais, cargas a 95% do que você usava antes. Depois, volte à progressão normal. É uma heurística, não um protocolo publicado.',
  pick_template: 'Escolha um modelo para visualizar.', th_exercise: 'Exercício', th_zone: 'Zona', th_before: 'Antes', th_after: 'Depois',
  save: 'Salvar no Hevy', save_all: 'Salvar todas as rotinas', copy: 'Copiar JSON', copied: 'Copiado.', card: 'Compartilhar cartão', card_dl: 'Baixar cartão',
  saved_one: 'Salvo na pasta “{folder}” do Hevy.', saved_all: '{n} rotinas salvas na pasta “{folder}”.', need_connect: 'Conecte ao Hevy para salvar (dados demo/colados: use Copiar JSON).',
  save_err: '{msg}. Use Copiar JSON como alternativa.', folder_name: 'Deload', title_deload: '{name} - Deload ({preset})', title_return: '{name} - Semana de retorno',
  notes_deload: 'Semana de deload. Cargas/reps ajustadas por zona de treino.', notes_return: 'Semana de retorno após deload. Cargas a 95% do que você usava antes.',
  foot: 'Os padrões são uma síntese de pesquisas sobre deload, tapering e manutenção, não uma prescrição.', foot_sources: 'Fontes e limites',
  sample_banner: 'Dados de exemplo, não são seus. Toque em “Conectar com o Hevy” no cartão Dados para ver a sua análise.', sample_banner_paste: 'Mostrando dados colados. Nada é salvo no Hevy.',
  st_demo: 'Dados de demonstração carregados.', st_paste: 'Dados colados carregados.', st_key: 'Informe sua chave da API primeiro.', st_conn: 'Conectando…', st_loading: 'Carregando {what}… {n}',
  st_loaded: '{w} e {r} carregados.', n_workouts_one: '{n} treino', n_workouts_other: '{n} treinos', n_routines_one: '{n} rotina', n_routines_other: '{n} rotinas',
  err_key: 'O Hevy recusou as credenciais', err_api: 'Erro da API do Hevy {n}', err_cors: 'Não foi possível acessar a API do Hevy pelo navegador (provavelmente CORS). Adicione um proxy nas configurações de conexão ou use Colar.', err_json: 'JSON inválido.',
  r_need_history: 'São necessárias pelo menos 4 semanas de histórico para personalizar.',
  r_block_over_one: '{n} semana desde o último deload; seu bloco costuma durar ~{typical}.', r_block_over_other: '{n} semanas desde o último deload; seu bloco costuma durar ~{typical}.',
  r_block_soon_one: '{n} semana de um bloco de ~{typical}; o deload está chegando.', r_block_soon_other: '{n} semanas de um bloco de ~{typical}; o deload está chegando.',
  r_block_ok_one: '{n} semana de um bloco de ~{typical}.', r_block_ok_other: '{n} semanas de um bloco de ~{typical}.',
  r_long_block: 'Mais de 8 semanas sem deload.',
  r_strength_down: 'A força estimada caiu em {down} de {total} exercícios.', r_strength_dip: 'A força estimada oscilou para baixo em {down} de {total} exercícios.',
  r_rpe_up: 'O esforço subiu {shift} pontos de RPE nos mesmos exercícios (séries mais perto da falha).', r_rpe_rise: 'O esforço subiu {shift} pontos de RPE nos mesmos exercícios.',
  r_volume_ramp: 'O volume da semana passada ficou {pct}% acima da sua média recente.',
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
  return s.replace(/\{(\w+)\}/g, (_, p) => (params[p] ?? `{${p}}`));
}

/** Localised text for one analysis reason item ({code, ...params}). */
export const reasonText = (item, l = lang) => t(`r_${item.code}`, item, l);
