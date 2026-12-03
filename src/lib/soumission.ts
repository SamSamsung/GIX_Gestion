import { startTransition, type FormEvent } from "react";

/**
 * Gestionnaire onSubmit pour une action issue de useActionState.
 * React 19 vide automatiquement un <form action={…}> après l'action, ce qui
 * ferait perdre la saisie de l'utilisateur en cas d'erreur : on soumet donc
 * manuellement et la réinitialisation reste un choix explicite.
 */
export function soumettreSans(executer: (f: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    startTransition(() => executer(donnees));
  };
}
