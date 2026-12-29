# Guia do projeto — Rua do Pique

Vale para qualquer agente (Claude, Codex) e para pessoas. O `CLAUDE.md` aponta para este arquivo.

## O que é
Esconde-esconde multiplayer em primeira pessoa, no navegador (celular e PC). Cliente React + React Three Fiber, servidor Node + Socket.IO + Rapier. O servidor é autoritativo.

## Alvo visual
Referência: `docs/referencia-estilo.webp`. **Cartoon plano**, caloroso e legível no celular:
- Cores chapadas e vivas, formas simples e arredondadas, proporções "gordinhas".
- Sombreamento toon em degraus (`meshToonMaterial` + `gradientMap` de `src/toon.ts`) e **contorno escuro fino** (casco invertido, `INK`).
- Céu azul limpo com nuvens, grama verde, caminho de terra cor de telha, muros cinza, telhas laranja, madeira laranja-quente.
- Esconderijos precisam se destacar do resto (a jogabilidade vem antes do detalhe).
- Sem texturas fotográficas. Detalhe pequeno vira forma ou cor, não textura.
- O visual semi-realista (`?estilo=realista`) e a luz dourada (`?luz=dourada`) são opcionais, só para comparação.

## Regras de trabalho (dois agentes na mesma `main`)
- `git pull --rebase origin main` **antes** de começar e antes de cada push.
- Mudanças pequenas e pontuais, direto na `main`. A VPS atualiza sozinha em ~1-2 min a cada push, então rode `npm run build && npm test` antes de enviar.
- Divisão sugerida, para evitar conflitos:
  - Estilo do mundo, cenário, objetos de cena, interface: `src/scene.tsx`, `src/toon.ts`, `src/furniture*.tsx`, `src/props.tsx`, `src/Backyard.tsx`, `src/style.css`.
  - Personagem e animações: `src/MixamoAvatar.tsx`, `src/AnimationLab.tsx`, `shared/animation-*`, `server/avatar-motion.mjs`.
  - Regras do jogo e servidor: `server/*`, `shared/map.mjs` (geometria e colisão).
- Colisão e esconderijos ficam em `shared/map.mjs`; os modelos 3D só desenham o que o servidor já conhece. Mantenha as medidas (w, d, h) iguais.
- Segurança: o `token` de sessão nunca vai para outros jogadores (só o `id` público derivado dele).

## Comandos
`npm ci` · `npm run dev` · `npm run build` (tsc + vite) · `npm test` · `npm run test:browser` (precisa do app rodando).
