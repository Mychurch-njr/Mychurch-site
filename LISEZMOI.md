# MYCHURCH — site web

Site public de MYCHURCH : recherche des lieux de culte, carte, fiches, branches, événements, avis et
proposition de nouveaux lieux. Construit avec Next.js 14 et relié à la base Supabase (PostgreSQL + PostGIS).

## Pages (interface alignée sur la maquette mobile)

| Adresse | Contenu |
| --- | --- |
| `/bienvenue`, `/langue` | Écran d'accueil et choix de la langue (français disponible, autres langues à venir) |
| `/` | Accueil : recherche, tuiles Carte / Événements / Actualités / Favoris, lieux à proximité, événements à venir |
| `/bible` | Bible Louis Segond 1910 et World English Bible : livres, chapitres, référence (Jean 3:16), versets enregistrés, partage |
| `/recherche` | Filtres (confession, distance), carte, résultats triés par distance |
| `/carte` | Carte plein écran, fiche flottante, Voir détails, Itinéraire (Google Maps, Apple Plans, Waze) |
| `/lieu/[id]` | Fiche à onglets Infos / Avis / Événements / Médias, Appeler, Itinéraire, S'abonner, avis |
| `/evenements` | Calendrier mensuel et liste des événements |
| `/notifications` | Actualités des lieux suivis (événements, annonces) |
| `/favoris`, `/mes-avis`, `/compte` | Profil, lieux suivis, avis |
| `/espace-responsable` | Espace professionnel : statistiques, informations, événements, annonces |
| `/connexion`, `/proposer`, `/contact`, `/a-propos`, `/confidentialite`, `/conditions` | Compte, proposition d'un lieu, pages d'information |

Sur téléphone, une barre d'onglets (Accueil, Carte, Événements, Profil) s'affiche en bas ; sur ordinateur, le menu est en haut.

## 1. Préparer la base Supabase

1. Si ce n'est pas déjà fait, exécutez `sql/001-base-de-donnees.sql` dans **SQL Editor**.
2. Exécutez ensuite `sql/002-fonctions-site.sql` (vue `lieux_publics`, fonction `rechercher_lieux`, sécurité).
   Puis `sql/003-comptes-et-espace-responsable.sql` (comptes, avis, espace responsable, contact),
   puis `sql/004-maquette-notes-annonces-stats.sql` (notes moyennes, annonces, vues et statistiques).
   puis `sql/005-christianisme-seulement.sql` (ne garde que le christianisme).
   puis `sql/006-musique-videos-admin.sql` (musique gospel, clips, profil administrateur, vidéos des églises).
   puis `sql/008-photos-des-eglises.sql` (photos des églises), puis, pour tester, `sql/007-lieux-de-demonstration.sql` (lieux fictifs à supprimer avant le lancement).
3. Ajoutez quelques lieux avec leur position (`st_makepoint(longitude, latitude)::geography`) et le statut
   `verifie` ou `en_attente` : seuls ces deux statuts apparaissent sur le site.

## 2. Mettre le code sur GitHub

Créez un dépôt vide nommé `mychurch-site` sur github.com, puis déposez-y le contenu de ce dossier.

## 3. Mettre en ligne avec Vercel

1. Sur vercel.com, connectez-vous avec votre compte GitHub.
2. **Add New → Project**, choisissez le dépôt `mychurch-site`, puis **Import**.
3. Dans **Environment Variables**, ajoutez les deux valeurs trouvées dans Supabase,
   **Project Settings → API** :
   - `NEXT_PUBLIC_SUPABASE_URL` = l'adresse du projet (Project URL)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = la clé publique `anon`
4. **Deploy**. Vercel donne une adresse en `.vercel.app` ; un nom de domaine (par ex. `mychurch.cd`)
   se branche ensuite dans **Settings → Domains**.

La clé `anon` peut être publique : ce sont les règles de sécurité de la base qui protègent les données.
Ne mettez jamais la clé `service_role` dans le site.

## 4. Travailler sur l'ordinateur (facultatif)

```
npm install
cp .env.example .env.local   # puis remplir les deux valeurs
npm run dev                  # http://localhost:3000
```

## À venir

- Connexion par SMS, Google et Apple
- Tableaux de bord d'administration (4 niveaux) et modération des avis
- Traductions anglais, lingala, arabe
- Fournisseur de tuiles de carte dédié quand le trafic augmentera

## Connexion et inscription (réglages Supabase)

Dans Supabase > Authentication :
1. **URL Configuration** : Site URL = l'adresse du site (ex. `https://mychurch-rdc.netlify.app`) ; Redirect URLs : ajouter `https://mychurch-rdc.netlify.app/**`.
2. **Sign In / Providers > Email** : « Enable email provider » activé. Pour que l'inscription fonctionne tout de suite, désactiver « Confirm email » (l'envoi d'e-mails du plan gratuit est limité à quelques messages par heure).
3. Facultatif, connexion Google : activer le fournisseur Google dans Supabase, puis ajouter la variable Netlify `NEXT_PUBLIC_GOOGLE_AUTH` = `1` et redéployer.
