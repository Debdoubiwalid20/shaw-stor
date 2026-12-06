# BLÉDARD® — DROP 001

Concept store streetwear inspiré du rap marocain — pièces oversize, séries courtes, fierté 212.
Sélection de produits fictive ; projet portfolio, aucun lien avec SHAW / Papelrec.

**Boutique en ligne :** https://bledard-store-b7w9lwos0l0.qoder.website/

| Espace | Lien | Description |
| --- | --- | --- |
| Boutique | [bledard-store…/](https://bledard-store-b7w9lwos0l0.qoder.website/) | Drop 001, panier, wishlist, checkout 3 étapes |
| Suivi client | [suivi/index.html](https://bledard-store-b7w9lwos0l0.qoder.website/suivi/index.html) | N° de commande + téléphone → statut, transporteur, ETA |
| Espace gérant | [admin/index.html](https://bledard-store-b7w9lwos0l0.qoder.website/admin/index.html) | Commandes, confirmation, expédition, suivi (login Qoder) |
| Miroir statique | [debdoubiwalid20.github.io/shaw-stor](https://debdoubiwalid20.github.io/shaw-stor/) | Ce repo en demo — le checkout n'y enregistre rien |

## Fonctionnalités

- **Boutique** — produits avec tailles, recherche, tri, wishlist (localStorage), panier par taille,
  promo `BLED10` (−10 %), livraison offerte dès 500 DH, code `CASA212` (livraison offerte).
- **Checkout** — 3 étapes validées (contact, livraison/paiement, récap), téléphone marocain vérifié,
  clé d'idempotence par session : un double-clic ne crée jamais deux commandes.
- **Commandes réelles** — table Postgres privée, prix et promos recalculés côté serveur :
  un panier trafiqué ne peut pas changer le total.
- **Espace gérant** — connexion Qoder, stats (en attente / confirmées / expédiées / CA),
  filtres et recherche, fiche commande avec appel/WhatsApp, transitions de statut,
  édition du suivi (transporteur, n° de suivi, date estimée) et suppression.
- **Suivi client** — page mobile `/suivi/` : timeline reçue → confirmée → expédiée,
  transporteur, n° de suivi et date de livraison estimée.

## Architecture

```
index.html, css/, js/     → vitrine statique (aucun framework)
suivi/                    → page de suivi client
admin/                    → tableau de bord gérant
functions/app/index.ts    → Edge Function Qoder Sites (routeur)
functions/app/routes.mjs  → logique commandes / suivi (JS pur, testable)
schema/orders.sql         → table app.orders (Postgres privé)
scripts/build-site.mjs    → assemble dist/ pour la publication Qoder
```

Frontière de confiance : le navigateur n'envoie que `{ id, size, qty }` ; le serveur recompose
noms et prix depuis son propre catalogue, valide les champs, puis écrit dans Postgres.
Les routes d'administration exigent un visiteur connecté à Qoder (`requireUser`) ;
si le secret `ADMIN_TOKEN` est configuré, il devient le garde-fou strict à la place.

### API (`/functions/v1/app`)

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | Ping |
| `POST` | `/api/orders` | public (same-origin) | Créer une commande (idempotent) |
| `GET` | `/api/track?ref=&phone=` | public | Suivi client (n° + téléphone requis) |
| `GET` | `/api/orders` | gérant | Liste + compteurs par statut |
| `PATCH` | `/api/orders/:id` | gérant | Statut et/ou infos de suivi |
| `DELETE` | `/api/orders/:id` | gérant | Suppression définitive |

## Développement

```bash
npm run build   # assemble dist/ (index, css, js, assets, admin, suivi)
npm run serve   # http://127.0.0.1:8080 — sert dist/
```

Aucune dépendance runtime : HTML, CSS et JavaScript natifs. Le miroir GitHub Pages est déployé
depuis la racine du repo ; sur `*.github.io`, le checkout bascule en mode démo (aucune commande
enregistrée) et la page suivi indique que le service n'existe que sur la boutique officielle.

## Notes

- Paiement à la livraison uniquement (démo) — aucune carte n'est débitée.
- Produits, prix et identité visuelle sont une création originale de portfolio.
- Admin public-gated : le site est accessible à tous, le tableau de bord exige un compte Qoder.
