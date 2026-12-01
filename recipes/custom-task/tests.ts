import { retrievalTests } from '@zukhruf/mteb/promptfoo';

import { Faq } from './task.ts';

export default () => retrievalTests(new Faq());
