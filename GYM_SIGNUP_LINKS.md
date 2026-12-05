# Gym signup links

Each link pre-selects that gym on `/signup` (still editable if someone
follows the wrong one). Use these anywhere a gym-specific signup link is
needed — a waitlist confirmation email, an ad campaign's landing page, a
newsletter, printed signage, wherever.

| Gym | Link |
|---|---|
| Aylesbury Berryfields | https://www.myfitpod.app/signup?gym=Aylesbury%20Berryfields |
| Basingstoke | https://www.myfitpod.app/signup?gym=Basingstoke |
| Berkhamsted | https://www.myfitpod.app/signup?gym=Berkhamsted |
| Crewe | https://www.myfitpod.app/signup?gym=Crewe |
| Croydon (opening soon) | https://www.myfitpod.app/signup?gym=Croydon |
| Fairford Leys | https://www.myfitpod.app/signup?gym=Fairford%20Leys |
| Hackney | https://www.myfitpod.app/signup?gym=Hackney |
| Hove (Brighton) | https://www.myfitpod.app/signup?gym=Hove |
| Kingston upon Thames | https://www.myfitpod.app/signup?gym=Kingston%20upon%20Thames |
| Milton Keynes | https://www.myfitpod.app/signup?gym=Milton%20Keynes |
| Oxford East | https://www.myfitpod.app/signup?gym=Oxford%20East |

Built 2026-08-18 (see `ROADMAP.md`, "Signup gym pre-fill via `?gym=`
link"). The gym names must match `GYM_NAMES` in `src/lib/gym.ts` exactly
— if a gym is ever renamed there, update its link here too.
