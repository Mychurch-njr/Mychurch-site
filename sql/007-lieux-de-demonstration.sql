-- MYCHURCH : lieux de DÉMONSTRATION pour tester le site (à supprimer avant le lancement public)
-- Ce sont des lieux fictifs, placés au centre approximatif de communes de Kinshasa.
-- Ils sont marqués « en attente » (pas de badge « Vérifié »).
-- Supprimer plus tard : delete from lieux where nom like '[Démo]%';

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, position, horaires, presentation, statut) values
('[Démo] Église Centrale de la Gombe', 'chr', 'Protestantisme', 'Église protestante', 'Kinshasa', 'Gombe', 'Centre-ville', st_makepoint(15.3007, -4.3071)::geography, 'Dim. 8 h et 10 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Paroisse Saint-Joseph de Limete', 'chr', 'Catholicisme', 'Église catholique', 'Kinshasa', 'Limete', 'Industriel', st_makepoint(15.3446, -4.3390)::geography, 'Dim. 7 h et 9 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Assemblée de Bandalungwa', 'chr', 'Protestantisme', 'Pentecôtiste', 'Kinshasa', 'Bandalungwa', 'Centre', st_makepoint(15.2862, -4.3405)::geography, 'Dim. 9 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Église du Réveil de Lemba', 'chr', 'Protestantisme', 'Réveil', 'Kinshasa', 'Lemba', 'Righini', st_makepoint(15.3200, -4.3900)::geography, 'Dim. 8 h 30', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Paroisse Notre-Dame de Ngaliema', 'chr', 'Catholicisme', 'Église catholique', 'Kinshasa', 'Ngaliema', 'Binza', st_makepoint(15.2550, -4.3600)::geography, 'Dim. 7 h 30 et 10 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Église Kimbanguiste de Kasa-Vubu', 'chr', 'Kimbanguisme', 'Église kimbanguiste', 'Kinshasa', 'Kasa-Vubu', 'Centre', st_makepoint(15.3100, -4.3380)::geography, 'Dim. 9 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Assemblée de Matete', 'chr', 'Protestantisme', 'Pentecôtiste', 'Kinshasa', 'Matete', 'Centre', st_makepoint(15.3300, -4.3800)::geography, 'Dim. 9 h 30', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Église Évangélique de Kintambo', 'chr', 'Protestantisme', 'Évangélique', 'Kinshasa', 'Kintambo', 'Centre', st_makepoint(15.2700, -4.3300)::geography, 'Dim. 8 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Cathédrale de démonstration de Lingwala', 'chr', 'Catholicisme', 'Église catholique', 'Kinshasa', 'Lingwala', 'Centre', st_makepoint(15.2980, -4.3270)::geography, 'Dim. 7 h, 9 h et 11 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente'),
('[Démo] Assemblée de Masina', 'chr', 'Protestantisme', 'Pentecôtiste', 'Kinshasa', 'Masina', 'Sans-fil', st_makepoint(15.3900, -4.3900)::geography, 'Dim. 9 h', 'Lieu de démonstration pour tester MYCHURCH.', 'en_attente');

-- Vous devenez responsable du premier lieu (pour tester l'espace professionnel, les événements et les vidéos).
-- Remplacez l'adresse par la vôtre avant d'exécuter ce bloc :
insert into roles (utilisateur, niveau, lieu_id)
select u.id, 'responsable', l.id
from auth.users u, lieux l
where u.email = 'emmanuelsayrus99@gmail.com' and l.nom = '[Démo] Église Centrale de la Gombe'
limit 1;
