import React, { useState } from 'react';
import { prefs, savePrefs } from '../../reader/storage';
import { SEND_AFTER, type SendAfter } from '../../reader/turnTaking';
import { CheckRow, Group, Help, Section } from '../kit';
import { SettingAnchor } from '../settingFocus';

const label = (after: SendAfter) => (after === 'tap' ? 'Only when I tap Send' : `After ${after} seconds of quiet`);

/** Settings, Reading and listening, Texts, videos and podcasts: when a hands-free line in Situations is sent (src/reader/turnTaking.ts). */
export function HandsFreeSendSetting() {
  const [after, setAfter] = useState(prefs().handsFreeSend);
  return (
    <SettingAnchor id="handsFreeSend">
      <Section
        title="Hands-free: send my line"
        footer={<Help>Any sound you make starts the wait again, so you can think out loud. Longer gives you more time. Shorter keeps the conversation moving.</Help>}
      >
        <Group accessibilityRole="radiogroup">
          {SEND_AFTER.map((a, i) => (
            <CheckRow key={a} first={i === 0} label={label(a)} selected={a === after} onPress={() => { savePrefs({ handsFreeSend: a }); setAfter(a); }} />
          ))}
        </Group>
      </Section>
    </SettingAnchor>
  );
}
