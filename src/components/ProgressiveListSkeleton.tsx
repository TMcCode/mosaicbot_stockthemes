import styles from "./ProgressiveListSkeleton.module.css";

type ThemesProps = {
  variant: "themes";
  rows?: number;
};

type GroupsProps = {
  variant: "groups";
  cards?: number;
};

type Props = ThemesProps | GroupsProps;

/** Lightweight placeholders for the next progressive block (themes/groups indexes). */
export function ProgressiveListSkeleton(props: Props) {
  if (props.variant === "groups") {
    const n = props.cards ?? 6;
    return (
      <ul className={styles.cardGrid} aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className={styles.card}>
            <span className={`${styles.line} ${styles.title}`} />
            <span className={`${styles.line} ${styles.meta}`} />
            <span className={`${styles.line} ${styles.meta}`} />
          </li>
        ))}
      </ul>
    );
  }

  const n = props.rows ?? 8;
  return (
    <ul className={styles.list} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className={styles.row}>
          <span className={`${styles.line} ${styles.title}`} />
          <span className={`${styles.line} ${styles.meta}`} />
        </li>
      ))}
    </ul>
  );
}
