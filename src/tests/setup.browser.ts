import { afterEach } from 'vitest';
import { cleanup } from 'vitest-browser-react';

// The files share the browser, and with it the language another one chose:
// each starts in English, whatever ran before. In the cookie i18next reads,
// without loading it here: some files mock it
document.cookie = 'i18next=en; path=/; samesite=lax';

afterEach(cleanup);
