export const LANDING_FAQ = [
  { question: 'Qu’est-ce qu’un Workspace ?', answer: 'Un espace de travail qui rassemble une équipe, ses membres et ses projets. Vous pouvez appartenir à plusieurs espaces et garder leurs contenus séparés.' },
  { question: 'Peut-on créer plusieurs projets dans un espace ?', answer: 'Oui. Chaque projet appartient à un seul Workspace et dispose de son Kanban, de ses membres et de ses rubriques Documents, Fichiers et Réunions.' },
  { question: 'Plusieurs personnes peuvent-elles modifier le même document ?', answer: 'L’édition simultanée fait partie de la vision de MeshX et reste en développement. L’éditeur actuel permet déjà de rédiger et de conserver des brouillons dans votre navigateur.' },
  { question: 'Comment fonctionne le mode hors ligne ?', answer: 'Les brouillons locaux sont conservés dans le navigateur utilisé. La synchronisation collaborative après reconnexion est en développement ; l’ensemble des fichiers et des modules n’est pas disponible hors ligne.' },
  { question: 'Peut-on attribuer une tâche à plusieurs collaborateurs ?', answer: 'Oui. Les personnes autorisées peuvent affecter plusieurs membres du projet à une même tâche, définir une priorité et fixer une échéance.' },
  { question: 'Comment sont générés les comptes rendus de réunions ?', answer: 'La génération à partir d’un enregistrement ou d’une transcription est prévue et reste en développement. Le parcours visé comprend une relecture humaine avant toute conversion d’une action en tâche.' }
] as const;

export const LANDING_STEPS = [
  { number: '01', title: 'Créez votre espace.', description: 'Un nom, une équipe et un endroit où se retrouver.' },
  { number: '02', title: 'Donnez un cadre aux idées.', description: 'Un projet pour chaque initiative. Une place pour chaque ressource.' },
  { number: '03', title: 'Passez au concret.', description: 'Répartissez les tâches, rédigez et partagez le travail.' },
  { number: '04', title: 'Avancez ensemble.', description: 'Retrouvez les priorités, les participants et le contexte de vos projets.' }
] as const;
