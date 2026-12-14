# Changelog

## 1.4.0 — 2026-12-13

A numeração passa a seguir as libs de estatísticas (`@botgate/botgate-stats-reporter` e `botgate-stats-reporter-py`).

### Correções
- **API fora do ar, timeout ou limite (429) não apagam mais as configurações:** a lib usa a última cópia boa do cache. Antes devolvia `{}` e as boas-vindas e os logs paravam sem aviso.
- **API key inválida (401)** agora avisa (uma vez) em vez de ficar em silêncio, e espera 5 min antes de tentar de novo.
- **Tipos certos:** `welcome_message` (e as outras mensagens) é o objeto do editor de embed (`{ content, embed }`), não um texto. Entraram os campos de saída (`leave_*`) e dos 7 tipos de log.
- O cache tem limite de tamanho (`maxCacheSize`, padrão 1000) e vários pedidos do mesmo servidor ao mesmo tempo viram uma chamada só.
- ID de servidor inválido não chama a API.
- User-Agent com a versão certa.

### Novidades
- `renderMessage(template, placeholders)`: mensagem do Dashboard → `{ content, embeds }` pronto para `channel.send()`, respeitando os limites do Discord e ignorando links inválidos.
- `getWelcome`, `getLeave` e `getLogTarget`: canal + mensagem, se o módulo estiver ligado e completo.
- `memberPlaceholders`, `userPlaceholders`, `guildPlaceholders`, `applyPlaceholders` e a lista `PLACEHOLDERS`.
- `getPrefix(guildId, fallback)`.
- Evento `error` (códigos `INVALID_API_KEY`, `RATE_LIMITED`, `FETCH_FAILED`), opções `maxCacheSize`, `timeoutMs` e `logger`.
- `BotGateApiError`, `LOG_TYPES`, `VERSION` e todos os tipos exportados.

### Por dentro
- Zero dependências: usa o `fetch` do próprio Node (saiu o `axios`). Requer Node 18+.
- Build com `tsup` (ESM + CommonJS + tipos dos dois).
- Testes automáticos com `node:test` (`npm test`).

### Compatibilidade
Quem usa a 1.0.x pode atualizar sem mudar código: `new BotGateSDK({ apiKey, cacheTtl, debug })`, `getGuildSettings`, `clearCache` e `getCacheSize` continuam iguais. Com `cacheTtl` informado, ele vale mais que o tempo sugerido pela API.

## 1.0.1 e anteriores
Veja o histórico de commits no GitHub.
