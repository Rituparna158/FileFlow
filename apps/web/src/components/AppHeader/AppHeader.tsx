import styles from './AppHeader.module.css';

export function AppHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.content}>
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span className={styles.name}>FileFlow</span>
      </div>
    </header>
  );
}
