# MonPhy · export web

Export statique public de MonPhy. Le dépôt source jul1n/Fit reste privé. Dépendances Supabase conservées. Les réglages et données locales restent attachés à leur origine et ne sont pas transférés automatiquement depuis houss.in. Les futurs exports devront utiliser le préfixe /monphy-web.

Site : https://jul1n.github.io/monphy-web/

Déploiement automatique par GitHub Actions à chaque envoi sur main.

## Régénérer le site

Depuis jul1n/Fit, avec `NEXT_BASE_PATH=/monphy-web`, `NEXT_SITE_ORIGIN=https://jul1n.github.io` et les deux variables publiques Supabase, lancer `npm run build`, puis copier `out/` dans `site/` sans `.htaccess`. Conserver `site/.nojekyll` et `site/sw.js`.

## Licence

Le code est sous [licence MIT](LICENSE). Les bibliothèques et les données nutritionnelles de tiers gardent leurs propres conditions.
