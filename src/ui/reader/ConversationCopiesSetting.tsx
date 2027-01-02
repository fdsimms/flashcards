import React, { useState } from 'react';
import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import { COPY_DAYS, withClear } from '../../reader/conversationCopies';
import { changeCopies } from '../../reader/conversationCopiesStorage';
import { prefs, savePrefs } from '../../reader/storage';
import { Group, Help, Section, SwitchRow } from '../kit';
import { SettingAnchor } from '../settingFocus';
import { sendCopiesNow } from '../tools/ConversationCopies';

/** Settings, Reading and listening, Texts, videos and podcasts: whether the server has a copy of each past conversation (src/reader/conversationCopies.ts). */
export function ConversationCopiesSetting() {
  const [on, setOn] = useState(prefs().conversationCopies);
  const put = (to: boolean) => { savePrefs({ conversationCopies: to }); setOn(to); sendCopiesNow(); };
  const deleteThem = () => {
    put(false);
    changeCopies(withClear).then(sendCopiesNow, (e) => Alert.alert("Couldn't delete the copies", failureText(e, { next: 'Turn this on and off again to try again.' })));
  };
  return (
    <SettingAnchor id="conversationCopies">
      <Section footer={<Help>{`As text, not your voice, for ${COPY_DAYS} days. You can then ask Claude to check its corrections and replies in them.`}</Help>}>
        <Group>
          <SwitchRow
            first
            label="Copy conversations to your server"
            value={on}
            onValueChange={(to) => {
              if (to) { put(true); return; }
              Alert.alert('Stop copying conversations?', 'New ones will be on this iPhone only. You can keep the copies already on your server, or delete them.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Keep the copies', onPress: () => put(false) },
                { text: 'Delete the copies', style: 'destructive', onPress: deleteThem },
              ]);
            }}
          />
        </Group>
      </Section>
    </SettingAnchor>
  );
}
