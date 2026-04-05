# Thaïlande — Site éphémère

Un site à usage unique par visiteur. Chaque personne vit sa propre expérience irréversible.

---

## Démarrage

```bash
npm install
npm start
```

Dev avec hot-reload :
```bash
npm run dev
```

---

## Ajouter des photos

Déposer les fichiers `.jpg`, `.jpeg`, `.webp` ou `.png` dans le dossier `/photos/`.
Le serveur les détecte automatiquement au démarrage.

```
/photos/
  DSC_0042.jpg
  IMG_3871.webp
  ...
```

---

## Variables d'environnement

| Variable     | Défaut          | Description                          |
|--------------|-----------------|--------------------------------------|
| `PORT`       | `3000`          | Port du serveur                      |
| `ADMIN_TOKEN`| `admin-secret`  | Token pour les routes d'admin        |

Créer un fichier `.env` ou les définir dans l'environnement de déploiement.

---

## Routes admin

### Lister tous les visiteurs
```
GET /admin/list?token=VOTRE_TOKEN
```
Retourne : `[{ uuid, seen, total, destroyed, startedAt }]`

### Reset un visiteur (repart de zéro)
```
GET /admin/reset/:uuid?token=VOTRE_TOKEN
```
Retourne : `{ reset: true, uuid }`

---

## Déploiement sur Railway

1. Créer un compte sur [railway.app](https://railway.app)
2. Installer la CLI :
   ```bash
   npm install -g @railway/cli
   railway login
   ```
3. Dans le dossier du projet :
   ```bash
   railway init
   railway up
   ```
4. Définir les variables d'environnement dans le dashboard Railway :
   - `ADMIN_TOKEN` → votre token secret
   - `PORT` → Railway le gère automatiquement

5. Pour uploader les photos, utiliser le volume Railway ou passer par la CLI :
   ```bash
   railway run node -e "console.log('ok')"
   ```
   > Note : Railway ne persiste pas les fichiers locaux entre déploiements.
   > Préférer un stockage externe (S3, Cloudflare R2) en production, ou Render avec disque persistant.

---

## Déploiement sur Render

1. Créer un compte sur [render.com](https://render.com)
2. Nouveau service → **Web Service** → connecter le repo Git
3. Paramètres :
   - **Build Command** : `npm install`
   - **Start Command** : `npm start`
   - **Environment** : Node
4. Variables d'environnement (onglet "Environment") :
   - `ADMIN_TOKEN` → votre token secret
5. **Disque persistant** (pour conserver photos et state.json) :
   - Onglet "Disks" → ajouter un disque
   - Mount Path : `/opt/render/project/src`
   - Taille : selon votre usage (1 GB suffit largement)

Render conserve les fichiers entre déploiements grâce au disque persistant.

---

## Structure des fichiers

```
/photos/          ← déposer les JPG/WEBP ici
/public/          ← assets statiques (favicon, fonts locales)
server.js         ← serveur Express + HTML inline
state.json        ← auto-généré, progression des visiteurs
package.json
README.md
```
