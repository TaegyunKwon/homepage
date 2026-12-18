// Each key identifies the paper linked in publications.json. The notes paraphrase
// the authors' abstracts. Keep these separate from the CV's bibliographic data.
export const notes: Record<string, { text: string; related?: [string, string] }> = {
  '10.5334/tismir.338': {
    text: 'How can we hear just the violin or the piano without losing the interplay of a live duet? Professional musicians played together in separate rooms. The 20 excerpts pair isolated recordings with piano MIDI, scores, and annotations for beats and individual notes.',
  },
  '2607.27296': {
    text: 'What changes when two pianists play the same passage? SKY-Piano lets researchers compare body and hand movement with the sound, MIDI, and written score. The collection covers 11 hours of performances by 7 professional and 12 amateur pianists.',
    related: ['/projects#multi-modal-piano', 'Pianist motion capture'],
  },
  '2602.03523': {
    text: 'A lead sheet gives the melody and chords but leaves the pianist to choose an accompaniment. D3PIA fills in those notes by looking at nearby chords and melodic events as it refines a piano roll. In listening tests, participants found the results more coherent than those of the comparison systems.',
  },
  '2509.08800': {
    text: 'PianoVAM captures everyday practice sessions. An overhead camera follows the hands while a Disklavier records audio and MIDI. The synchronized recordings let researchers test how much seeing the fingers helps a system identify the notes being played.',
    related: ['/projects#multi-modal-piano', 'Pianist motion capture'],
  },
  'poster_105.html': {
    text: 'A pianist often has to know when a flutist will start before hearing the first note. The study uses synchronized audio and video to measure facial movement and breathing, then tests how precisely those cues predict the entrance.',
    related: ['/projects#real-time-audiovisual', 'Live accompaniment'],
  },
  '2505.16259': {
    text: 'In Dialogue in Resonance, a second piano responds to a human pianist. A computer transcribes the live playing and uses the notes to shape its part within a written score. The paper follows the piece from composition through rehearsals to the premiere.',
    related: ['/art/xspace', 'X-Space performance'],
  },
  '2501.05068': {
    text: 'D3RM turns piano audio into a grid of notes over time. It starts with features from an acoustic model and repeatedly corrects the grid, using nearby notes as context. On the MAESTRO benchmark, the refined transcription improved on the baseline F1 score.',
  },
  '2509.15222': {
    text: 'Two browser tools address different stages of building a piano dataset. PiaRec records sound, video, MIDI, and session details together. ASDF lets annotators review the video to label which finger played each note.',
    related: ['/projects#multi-modal-piano', 'Pianist motion capture'],
  },
  '2010.01104': {
    text: 'A key can be struck again while its previous sound is still ringing. This model learns the order of note states such as attack, sustain, and release within one network. It achieved comparable transcription accuracy on MAESTRO with fewer parameters than earlier systems.',
  },
  'jeong19a.pdf': {
    text: 'A chord starts several notes at once, and each note can end at a different time. This model treats the score as a graph of related notes and uses the structure of measures to generate different interpretations of the same music.',
    related: ['/projects#expressive-music', 'Expressive performance'],
  },
  '1711.04480': {
    text: 'A transcription can help locate a performance in the score even when it misses notes. Two networks estimate which pitches sound and when they begin. On the MAPS piano dataset, the resulting alignment placed note starts within 10 milliseconds on average.',
  },
};
