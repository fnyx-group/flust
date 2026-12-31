# 0076 Short texts to read

## Context

flust says little about the habit itself. Some thoughts come back often for someone who tries to quit: that it is too late, that one lapse ruins everything, that an urge will not stop, that a therapist is for other people. A few plain sentences can answer them. Texts about health also carry a risk: they can promise too much, or stand in for a professional.

## Decision

A row "À lire" of "Parcours", under "Prendre un moment", opens four short texts, one page each, to turn with a finger or with "Suivant".

- Each text has a title, a few sentences, and a part that opens under them. For the first three, "Ce qu'on sait" says what the studies found, and their limits. For the fourth, "Où aller en France" says where to go.
- "Où aller en France" shows only when the region of the phone goes with France, by the same rule as the help numbers ([0027](0027-offline-help-resources.md)). The places it names are in France only. Elsewhere, the fourth text has nothing to open.
- Nothing is recorded: not that a text was opened, nor where the person stopped. The reader always opens on the first text. It is not an urge visit, and no reminder, notification or link opens it.
- The texts are in the app. There is no network request, no new dependency and no new permission. The sources are here and not in the app, which holds no link to them.
- It is dark in both themes, like "Prendre un moment", and behind the lock like every screen. The phone sleeps as usual.
- A wave of its own is over each text ([0070](0070-lines-that-move.md#update-2026-12-31-the-waves-over-the-short-texts)). Screen readers skip it.

### Before the first release

A psychologist or an addiction specialist must read the four texts, in every language of the app, before the first public release. Nobody of that profession has read them yet. It is a step of the [release](../development/release.md). A later change to what a text says needs such a reading too.

## Sources

They were read in December 2026. They are to be read again every year, and when a text changes.

### "Ce n'est pas irréversible"

- [López-Pinar and others, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12231474/), a review of 20 studies: 12 of a therapy led by a therapist, 6 of a program followed alone, 2 of both. They have from 1 to 946 people. How often or how long people watched is pooled from 10 studies that compare before and after, 871 people in all, and from 2 with a control group, 113 people. Single cases stand beside them. Three studies, 50 people in all, measured it again later. People reported their own results, and for every study the risk of bias is high or raises some concerns.
- The text therefore says "quand elles l'ont mesuré", that three checked later, and that these studies are weak. None tested flust.

### "Oublie la perfection"

- [Ince and others, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10598215/), an online survey of 67 people on what they live with, not on quitting. One of them, a man of 23, tells of his shame and disappointment after several attempts.
- The text therefore speaks of that one man, and says nothing of how many feel the same.

### "Une envie, ça passe"

- [Hanseder and Dantas, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9861829/): interviews of 13 men who feel addicted to pornography, on what they live with. Boredom and difficult emotions are among their reasons to watch.
- How long an urge lasts comes from guides on alcohol and tobacco: the [manual of Project MATCH](https://webarchive.library.unt.edu/web/20170213230800/https://pubs.niaaa.nih.gov/publications/ProjectMatch/match03.pdf) (Kadden and others, NIAAA), the [NHS](https://www.nhs.uk/better-health/quit-smoking/staying-smoke-free/understand-your-smoking-triggers-and-cravings/), and [Adis, Queensland Health](https://www.adis.health.qld.gov.au/sites/default/files/resource/file/Cravings_Fact_Sheet_v1_lc.pdf).
- No measured duration was found for pornography, so the text says that it was described mostly for tobacco and alcohol. [Roza and others, 2024](https://pubmed.ncbi.nlm.nih.gov/37788127/), on symptoms close to withdrawal, leaves their duration to be studied. Only its abstract was read, and the text does not rest on it.

### "Voir un psy n'est pas tabou"

- The first visit: an [interview with a psychologist](https://www.cidj.com/bien-vivre/sa-sante/premier-rendez-vous-chez-un-psy-a-quoi-s-attendre) by the CIDJ, 2024. "Vous faites juste connaissance" is a little lighter than what it says of that visit: the professional who reads the texts is asked to look at it.
- The CSAPA are free and confidential, and there is one in every département: [Drogues Info Service](https://www.drogues-info-service.fr/Tout-savoir-sur-les-drogues/Se-faire-aider/L-aide-specialisee-ambulatoire).
- Some CSAPA have built skills of their own on sexual addictions, "dépendances sexuelles" in the source, an answer of 2018: [Drogues Info Service](https://drogues-info-service.fr/content/view/pdf/87351). The text says "certains", and to ask them.

These sources are mostly about adults. The article of the CIDJ also points to a service for people from 3 to 17. Nothing more was checked for minors.

## Rejected options

- Marking a text as read, or coming back to the last one: it would keep a trace of what someone reads about themselves, for four short texts.
- A notification or a badge for a text: nobody should be called back to read.
- Links to the studies in the app: they lead out of flust to pages in English for researchers.
- "Où aller en France" everywhere: it sends people to places that they do not have.
- Places to go for every country: each needs sources of its own, checked every year. The help numbers already cover the countries of flust.
- A precise number of minutes for an urge: no source gives one for pornography.
- "Une vingtaine d'études ont suivi des personnes en thérapie. [...] Ce sont encore de petites études": six studies had no therapist, and the largest has 946 people.
- "Dans une étude, des gens racontent leur honte et leur déception": in that study, one man does.
- Texts loaded from a server: flust would have to reach the network, and the texts could change without a release.

## Consequences

- A text is changed in four languages at once, with its limits, and its sources are read again.
- A translation says no more than the French text. A test checks that the four languages have the same texts, not that they mean the same: a person has to read them.
