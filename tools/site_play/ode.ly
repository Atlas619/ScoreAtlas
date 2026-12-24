\version "2.24.0"
#(set-global-staff-size 27)
\paper { #(set-paper-size '(cons (* 200 mm) (* 138 mm))) indent = 0 left-margin = 14\mm right-margin = 12\mm top-margin = 8\mm bottom-margin = 6\mm tagline = ##f print-page-number = ##f ragged-last-bottom = ##f oddHeaderMarkup = ##f evenHeaderMarkup = ##f markup-system-spacing.basic-distance = 10 system-system-spacing.basic-distance = 26 }
\layout { \context { \Score \override SpacingSpanner.common-shortest-duration = #(ly:make-moment 1/4) } }
rh = \relative c' { \key c \major \time 4/4 \tempo "Allegretto"
  e4 e f g | g f e d | c c d e | e4. d8 d2 | \break
  e4 e f g | g f e d | c c d e | d4. c8 c2 | \pageBreak
  d4 d e c | d e8 f e4 c | d e8 f e4 d | c d g,2 | \break
  e'4 e f g | g f e d | c c d e | d4. c8 c2 \bar "|." }
lh = \relative c { \clef bass \key c \major
  <c e>1 | <b g>1 | <c e,>2 <b g> | <c g>2 <b g> |
  <c e>1 | <b g>1 | <c e,>2 <b g> | <b g>2 <c e,> |
  <b g>1 | <b g>2 <c g> | <b g>2 <gis e'> | <a fis'>2 <b g> |
  <c e>1 | <b g>1 | <c e,>2 <b g> | <b g>2 <c e,> }
\book { \header { title = "Ode to Joy" composer = "Ludwig van Beethoven" } \score { \new PianoStaff << \new Staff \rh \new Staff \lh >> } }
