'use client';
import Image from 'next/image';
import { useRef, useState } from 'react';
import type { ArtProject } from '../artProjectsData';
import styles from '../../../styles/ArtProject.module.css';

export default function Gallery({ images }: { images: ArtProject['images'] }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const image = images[index];
  const move = (n: number) => setIndex((i) => (i + n + images.length) % images.length);
  const controls = images.length > 1 && (
    <div className={styles.controls}>
      <button aria-label="Previous image" onClick={() => move(-1)}>
        ←
      </button>
      <span aria-live="polite">
        {index + 1} / {images.length}
      </span>
      <button aria-label="Next image" onClick={() => move(1)}>
        →
      </button>
    </div>
  );
  return (
    <div
      className={styles.gallery}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') move(-1);
        if (e.key === 'ArrowRight') move(1);
      }}
    >
      <button
        className={styles.stage}
        aria-label={'Enlarge image: ' + image.alt}
        onClick={() => dialog.current?.showModal()}
      >
        <Image src={image.src} alt={image.alt} fill priority sizes="(max-width: 860px) 90vw, 56vw" />
        <span aria-hidden="true">⤢</span>
      </button>
      <div className={styles.caption}>
        <span>{image.alt}</span>
        {controls}
      </div>
      {images.length > 1 && (
        <div className={styles.thumbs}>
          {images.map((item, i) => (
            <button
              key={item.src}
              aria-pressed={i === index}
              aria-label={item.alt}
              onClick={() => setIndex(i)}
            >
              <Image src={item.src} width={100} height={70} alt="" />
            </button>
          ))}
        </div>
      )}
      <dialog ref={dialog} className={styles.dialog} aria-label="Full size image">
        <button className={styles.close} aria-label="Close image" onClick={() => dialog.current?.close()}>
          ×
        </button>
        <Image src={image.src} alt={image.alt} width={image.width} height={image.height} unoptimized />
        <div className={styles.caption}>
          <a href={image.src} target="_blank" rel="noopener noreferrer">
            Original image ↗
          </a>
          {controls}
        </div>
      </dialog>
    </div>
  );
}
