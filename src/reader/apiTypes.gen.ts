// Generated from server/reader/openapi.json by `npm run api:types`. Don't edit it by hand:
// change the route's response model on the server and run that again.

export interface paths {
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Check */
        get: operations["check_api_check_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Status */
        get: operations["status_api_status_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/franki-counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Franki Counts */
        put: operations["franki_counts_api_franki_counts_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/franki-wanikani": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Franki Wanikani */
        put: operations["franki_wanikani_api_franki_wanikani_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/franki-crams": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Franki Crams */
        put: operations["franki_crams_api_franki_crams_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Topics */
        get: operations["topics_api_topics_get"];
        put?: never;
        /** Add Topic */
        post: operations["add_topic_api_topics_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topics/{topic_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove Topic */
        delete: operations["remove_topic_api_topics__topic_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Suggestions */
        get: operations["suggestions_api_suggestions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topics/{topic_id}/next": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Next Text */
        post: operations["next_text_api_topics__topic_id__next_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/shelf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Shelf */
        get: operations["shelf_api_shelf_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/shelf/write": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Write */
        post: operations["write_api_shelf_write_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/story": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start Story */
        post: operations["start_story_api_story_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/stories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stories */
        get: operations["stories_api_stories_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/stories/{story_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Story */
        get: operations["story_api_stories__story_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/stories/{story_id}/pin": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pin Story */
        post: operations["pin_story_api_stories__story_id__pin_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/stories/{story_id}/end": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** End Story */
        post: operations["end_story_api_stories__story_id__end_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/stories/{story_id}/continue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Continue Story */
        post: operations["continue_story_api_stories__story_id__continue_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/skip": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Skip */
        post: operations["skip_api_texts__text_id__skip_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ear-text": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ear Text
         * @description The easy text waiting to be heard in a language, whichever language the reader is on. With
         *     none waiting, asking starts one being written, for the next time.
         */
        post: operations["ear_text_api_ear_text_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/own-texts/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview */
        post: operations["preview_api_own_texts_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/own-texts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add */
        post: operations["add_api_own_texts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/translate-again": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Translate Again
         * @description Translates a video's or an episode's lines again, in the background, as the translator
         *     now does: for one added before it was told what it is (own_text.Context). The English is
         *     replaced run by run, so reading it again in a few minutes shows the new.
         */
        post: operations["translate_again_api_texts__text_id__translate_again_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/transcribe-again": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Transcribe Again
         * @description Has Azure transcribe an episode again, in the background, for one transcribed before each
         *     word's time was kept, then cuts its lines again and translates them. Reading the text says
         *     how it's going (Transcripts.again_state).
         */
        post: operations["transcribe_again_api_texts__text_id__transcribe_again_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/books": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Books
         * @description The language's books, each with how many chapters are read and the next one to read.
         */
        get: operations["list_books_api_books_get"];
        put?: never;
        /** Add Book */
        post: operations["add_book_api_books_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/books/{book_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Book
         * @description A book's chapters, each with how much of it the deck knows now (null while there's no
         *     word list), its reading time, and whether it's opened, being made, ready or read; `text_id`
         *     is the text to open it on (its first not read), and `unread` its texts still to read.
         */
        get: operations["get_book_api_books__book_id__get"];
        put?: never;
        post?: never;
        /**
         * Remove Book
         * @description Forgets a book; the chapters already opened stay in Your texts.
         */
        delete: operations["remove_book_api_books__book_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/books/{book_id}/chapters/{chapter}/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Preview Chapter
         * @description What opening a chapter gives and costs: read only (translated and glossed), or read and
         *     listen (recorded too).
         */
        post: operations["preview_chapter_api_books__book_id__chapters__chapter__preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/books/{book_id}/chapters/{chapter}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Open Chapter
         * @description Makes the chapter into texts (one per part), translated and glossed, and recorded when
         *     `listen`; returns their ids, each pending until it's made.
         */
        post: operations["open_chapter_api_books__book_id__chapters__chapter__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Past Texts */
        get: operations["past_texts_api_texts_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/texts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Audit Texts
         * @description Every language's texts, for review (audit.py): the shown ones unless `status` asks for
         *     those taken off the shelf unread, the dropped drafts, or all; `/api/texts` is the app's.
         */
        get: operations["audit_texts_api_audit_texts_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/texts/{text_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Text */
        get: operations["audit_text_api_audit_texts__text_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/listen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Listened
         * @description A finished text heard again with its words hidden. Only counted: no reading, no
         *     difficulty change. 404 for a text that wasn't read to the end. With a `key`, a listen
         *     already counted under it isn't counted twice.
         */
        post: operations["listened_api_texts__text_id__listen_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Text */
        get: operations["get_text_api_texts__text_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Line Audio */
        get: operations["line_audio_api_texts__text_id__lines__line__audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/slow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Slow Line
         * @description Records the line slowly if it isn't yet, and says when each of its words is spoken in
         *     that recording (`times`, one [start, end] in milliseconds or null per word of the line, as
         *     `words` has them), so the reader can follow along: the normal recording's times don't fit.
         */
        get: operations["slow_line_api_texts__text_id__lines__line__slow_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/choice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Choose */
        post: operations["choose_api_texts__text_id__choice_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/reading": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reading */
        post: operations["reading_api_texts__text_id__reading_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/words": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Words */
        get: operations["words_api_words_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ranks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ranks
         * @description Where each deck entry stands among its language's most common words (frequency.entry_place):
         *     its place (1 is the most common), None past the list's end, and the entries that are phrases,
         *     which no list of single words ranks. With `compounds`, a German or Norwegian word rarer than each of
         *     its parts lists them, for the MCP's check_words. Reads only: it never touches the deck or a card.
         */
        post: operations["ranks_api_ranks_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/words/clear": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Clear Word */
        post: operations["clear_word_api_words_clear_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/lessons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Lessons */
        get: operations["audit_lessons_api_audit_lessons_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/lessons/{lesson_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Lesson */
        get: operations["audit_lesson_api_audit_lessons__lesson_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/grammar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Grammar */
        get: operations["audit_grammar_api_audit_grammar_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/grammar/{kind}/{page_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Grammar Page */
        get: operations["audit_grammar_page_api_audit_grammar__kind___page_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/practice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Practice */
        get: operations["audit_practice_api_audit_practice_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/conversations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Conversations */
        get: operations["audit_conversations_api_audit_conversations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit/conversations/{copy_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit Conversation */
        get: operations["audit_conversation_api_audit_conversations__copy_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/explain": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Explain Line */
        post: operations["explain_line_api_texts__text_id__lines__line__explain_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/phrase": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Explain Phrase In Line */
        post: operations["explain_phrase_in_line_api_texts__text_id__lines__line__phrase_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/ask": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Phrase Chat */
        get: operations["phrase_chat_api_texts__text_id__lines__line__ask_get"];
        put?: never;
        /** Ask About Phrase In Line */
        post: operations["ask_about_phrase_in_line_api_texts__text_id__lines__line__ask_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/form": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Explain Form In Line */
        post: operations["explain_form_in_line_api_texts__text_id__lines__line__form_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Settings */
        get: operations["settings_api_settings_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update Settings */
        patch: operations["update_settings_api_settings_patch"];
        trace?: never;
    };
    "/api/auto-prepare": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** State */
        get: operations["state_api_auto_prepare_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auto-prepare/recent": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Recent
         * @description The episodes and videos prepared automatically in the last two weeks that are finished,
         *     for the phone's inbox to say which are new since it last looked.
         */
        get: operations["recent_api_auto_prepare_recent_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auto-prepare/source": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set Source
         * @description Turns preparing new ones on or off for a followed show, channel or playlist. Only what
         *     comes out after it's turned on is prepared.
         */
        post: operations["set_source_api_auto_prepare_source_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auto-prepare/new-videos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * New Videos
         * @description Which of the videos a followed channel or playlist lists now are new, for the phone to
         *     read the subtitles of; none when it isn't set to prepare them.
         */
        post: operations["new_videos_api_auto_prepare_new_videos_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auto-prepare/video": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add Video
         * @description Prepares one of a channel's or a playlist's new videos from the subtitles the phone read,
         *     within the month's limit; or keeps why the phone couldn't read them, so it isn't asked again.
         */
        post: operations["add_video_api_auto_prepare_video_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/voices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Voices */
        get: operations["voices_api_voices_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/speech": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Speak */
        post: operations["speak_api_speech_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/readings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Readings
         * @description For each Japanese word and its KanaReading, the reading to record it from, or None to
         *     record the kanji as written (japanese.spoken_reading): the MCP's add_tts_audio asks here,
         *     as it has no Sudachi of its own.
         */
        post: operations["readings_api_readings_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cast/sample": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cast Sample */
        post: operations["cast_sample_api_cast_sample_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cast/scene": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cast Scene */
        post: operations["cast_scene_api_cast_scene_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/production/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Check Attempt Route
         * @description Never writes to Anki or grades a card: it only answers.
         */
        post: operations["check_attempt_route_api_production_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sentences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sentences Route
         * @description Never writes to Anki or grades a card: it only reads the snapshot of the deck.
         */
        post: operations["sentences_route_api_sentences_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/journal": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Journal Home
         * @description The language's entries, newest first; the kinds of mistake their first checks, Situations
         *     and Sentences found in the last `days` days (0: all of them), most frequent first; and the
         *     study day's idea, with a few of the words being learned. Reads only.
         */
        get: operations["journal_home_api_journal_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/journal/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Journal Check
         * @description Checks an entry (one call to Claude) and keeps it: a new one, or `entry_id` written again.
         *     A new entry whose `key` was already checked (or is being checked) comes back as it was, with
         *     no call.
         */
        post: operations["journal_check_api_journal_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/journal/{entry_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Journal Entry */
        get: operations["journal_entry_api_journal__entry_id__get"];
        put?: never;
        post?: never;
        /**
         * Journal Delete
         * @description Deletes an entry and takes its mistakes out of the counts.
         */
        delete: operations["journal_delete_api_journal__entry_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/native/find": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Native Find
         * @description Each word's recordings, Lingua Libre's first. Reads only: nothing is kept on a note here.
         */
        post: operations["native_find_api_native_find_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/native/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Native Audio
         * @description One found recording, trimmed of the silence at its ends and leveled, as MP3; kept on disk
         *     after the first time.
         */
        get: operations["native_audio_api_native_audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar-topics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Grammar Topics */
        get: operations["list_grammar_topics_api_grammar_topics_get"];
        put?: never;
        /** Add Grammar Topic */
        post: operations["add_grammar_topic_api_grammar_topics_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar-topics/read-image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Read Grammar Topic Image
         * @description The grammar point an image (a photo of a book's page, a screenshot) is about, as a title
         *     to put in the New topic screen. Nothing is stored: the topic is made by a separate call
         *     once the owner has looked at the title.
         */
        post: operations["read_grammar_topic_image_api_grammar_topics_read_image_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar-topics/{topic_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Grammar Topic */
        get: operations["get_grammar_topic_api_grammar_topics__topic_id__get"];
        put?: never;
        post?: never;
        /** Delete Grammar Topic */
        delete: operations["delete_grammar_topic_api_grammar_topics__topic_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar-topics/{topic_id}/examples": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** New Grammar Examples */
        post: operations["new_grammar_examples_api_grammar_topics__topic_id__examples_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar-topics/{topic_id}/rewrite": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Rewrite Grammar Topic */
        post: operations["rewrite_grammar_topic_api_grammar_topics__topic_id__rewrite_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/scenes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Situation Scenes
         * @description The scenes by name, for an app older than `scene-list`.
         */
        get: operations["situation_scenes_api_situations_scenes_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/scene-list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Situation Scene List
         * @description Every scene to pick from, best fit to the deck first (Thai), each marked if it's a trip's.
         */
        get: operations["situation_scene_list_api_situations_scene_list_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/corrections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Corrections To Say
         * @description What the next conversation brings back, in the order to take it: lines corrected in Situations,
         *     Sentences, One-minute talk and Replying cards and not said right since, then those said right
         *     that are to be said again (corrections.to_bring_back). One that Claude hasn't yet been asked
         *     about, or whose English isn't known (worth.py), waits for the next time, and is asked about after this answer.
         */
        get: operations["corrections_to_say_api_corrections_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/corrections/{correction_id}/dismissed": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Not A Mistake
         * @description Marks a correction as no mistake, or takes that back: a dismissed one is never counted or
         *     brought back. Asking twice is the same as once. Never grades a card.
         */
        post: operations["not_a_mistake_api_corrections__correction_id__dismissed_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/corrections/points": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Corrections To Teach
         * @description The newest mistake on each grammar point and case ending in the last 60 days, in every language, newest
         *     first: the app starts the lesson of one whose card hasn't started next. Reads only.
         */
        get: operations["corrections_to_teach_api_corrections_points_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Setup
         * @description Who is who and why the learner is there, before a scene the learner starts. Just talk and a
         *     scene done again have their `roles` already, so the app doesn't ask.
         */
        post: operations["situation_setup_api_situations_setup_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/turn": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Turn
         * @description Never writes to Anki or grades a card: it only reads the snapshot of the deck.
         */
        post: operations["situation_turn_api_situations_turn_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/feedback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Feedback
         * @description The learner's lines checked, and the ones that needed a fix kept (corrections.py): `kept`
         *     is how many, and a line's `correction` is its id, to mark it as no mistake with. Never grades
         *     a card.
         */
        post: operations["situation_feedback_api_situations_feedback_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/slow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Slow
         * @description One of their lines again, spoken slowly by Azure: the clip's key for
         *     `/api/situations/audio/{key}`, or None when it couldn't be recorded. Made the first time it's
         *     asked for and kept like any clip.
         */
        post: operations["situation_slow_api_situations_slow_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/audio/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Situation Audio */
        get: operations["situation_audio_api_situations_audio__key__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/place": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Place
         * @description A place for a role-play: who is there, what to get done, and what it looks like. Never writes to Anki or
         *     grades a card.
         */
        post: operations["situation_place_api_situations_place_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/place/drawings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Drawings
         * @description Draws what a place needs that there is no drawing of, which takes a while, so the app asks while the learner
         *     reads what there is to do. Each is kept for the next place that has one.
         */
        post: operations["situation_drawings_api_situations_place_drawings_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/place/drawings/{name}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Situation Drawing Wrong
         * @description The learner says a drawing looks wrong, so it's drawn anew the next time. One that isn't there is as good as
         *     deleted.
         */
        delete: operations["situation_drawing_wrong_api_situations_place_drawings__name__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/drill/uses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Drill Uses
         * @description What the learner typed, as something to drill: how it's said, what it means, and the uses there are of it.
         */
        post: operations["situation_drill_uses_api_situations_drill_uses_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/drill": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Situation Drill
         * @description Every round of a drill, or more of one that's going on. Never writes to Anki or grades a card.
         */
        post: operations["situation_drill_api_situations_drill_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/phrase": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Explain Conversation Phrase */
        post: operations["explain_conversation_phrase_api_situations_phrase_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/situations/ask": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ask About Conversation Phrase */
        post: operations["ask_about_conversation_phrase_api_situations_ask_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/conversations/{copy_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Conversation Keep
         * @description Keeps a copy of a conversation, in place of the one already there. Never grades a card.
         */
        put: operations["conversation_keep_api_conversations__copy_id__put"];
        post?: never;
        /**
         * Conversation Remove
         * @description Deletes one. One that isn't there is as good as deleted.
         */
        delete: operations["conversation_remove_api_conversations__copy_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/conversations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Conversations Remove */
        delete: operations["conversations_remove_api_conversations_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/talk": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Check Talk
         * @description A talk's words, and at most two things to fix, which are kept with the other corrections.
         *     Never grades a card.
         */
        post: operations["check_talk_api_talk_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lessons Route */
        get: operations["lessons_route_api_lessons_get"];
        put?: never;
        /**
         * Make Lesson
         * @description Reads the deck's snapshot to keep the dialogue to words the learner knows; never writes to
         *     Anki or grades a card.
         */
        post: operations["make_lesson_api_lessons_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/topics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Lesson Topics Route
         * @description Ideas for a lesson's scene. Never makes a lesson, and only reads which scenes exist.
         */
        post: operations["lesson_topics_route_api_lessons_topics_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/words": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Lesson Words Route
         * @description The words in the language what was typed could mean, for the learner to pick from; writes
         *     nothing.
         */
        post: operations["lesson_words_route_api_lessons_words_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/{lesson_id}/marks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mark Route
         * @description Notes a phrase for a review. Never grades a card: a review is a lesson, nothing more.
         */
        post: operations["mark_route_api_lessons__lesson_id__marks_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/{lesson_id}/heard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Heard Route
         * @description Notes that the lesson was played to the end, so a later lesson may ask for its phrases.
         *     Never grades a card.
         */
        post: operations["heard_route_api_lessons__lesson_id__heard_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Make Review Route */
        post: operations["make_review_route_api_lessons_review_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/your-words": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Make Words Route
         * @description Your words (lesson.build_words): the words the app sends, each said with a pause to
         *     recall it, its meaning and an example. Made in the background like a review. Never grades a
         *     card: hearing a word isn't answering it.
         */
        post: operations["make_words_route_api_lessons_your_words_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/{lesson_id}/phrases/{index}/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Phrase Audio Route
         * @description A phrase of the lesson as it's said at normal speed, cut from the lesson's MP3, for a
         *     card's Audio field.
         */
        get: operations["phrase_audio_route_api_lessons__lesson_id__phrases__index__audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/{lesson_id}/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lesson Audio Route */
        get: operations["lesson_audio_route_api_lessons__lesson_id__audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/lessons/{lesson_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Lesson Route */
        delete: operations["delete_lesson_route_api_lessons__lesson_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/level": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Level
         * @description The language's level from its last snapshot of the deck: known words by frequency band
         *     (`bands`, each `start` to `end` places in the list), how many of the `top` most common are
         *     known, the share of everyday speech they make up (`speech`, 0 to 1, null without
         *     frequencies), and `history`, one figure a study day, oldest first, today's included. 404 for
         *     a language with no frequency list (Toki Pona), 409 before its deck has been read.
         */
        get: operations["get_level_api_level_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Ability
         * @description How fast the language's latest texts were read, and for the study week from `start` (the
         *     phone's start of its week, an ISO time with its offset) and the seven before it, how many of
         *     the questions asked before a text's words were seen were right.
         */
        get: operations["get_ability_api_ability_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cram/say/ask": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cram Say Ask
         * @description The next question of a talk in English about a lesson's topic, written by Claude. Reads
         *     nothing of the deck, writes no card and grades nothing.
         */
        post: operations["cram_say_ask_api_cram_say_ask_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cram/themes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cram Themes Route
         * @description Themes for a lesson, written by Claude from the learner's words (one, from what they said,
         *     with `said`). Reads the snapshot of
         *     the deck for the common words it lacks; adds no note, writes no card and grades nothing.
         */
        post: operations["cram_themes_route_api_cram_themes_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cram/words": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cram Words Route
         * @description Words Claude suggests for a cram's topic, for the learner to pick from. Writes nothing:
         *     the app tags the ones the deck has and queues the rest, each behind the learner's tap.
         */
        post: operations["cram_words_route_api_cram_words_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cram/phrases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cram Phrases Route
         * @description Phrases Claude writes for a cram's topic from its words, for the learner to pick from.
         *     Writes nothing: the app keeps the checked ones on the cram, and none is a note.
         */
        post: operations["cram_phrases_route_api_cram_phrases_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/mnemonics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Make Mnemonics */
        post: operations["make_mnemonics_api_mnemonics_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/word-meaning": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Word Meaning
         * @description The meaning of a tapped word nothing glosses (Engine.define_word): the kept one, else
         *     Claude's, asked now. Never writes to Anki or grades a card.
         */
        post: operations["word_meaning_api_word_meaning_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ask-card": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ask Card Route */
        post: operations["ask_card_route_api_ask_card_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/fix-card": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Fix Card Route */
        post: operations["fix_card_route_api_fix_card_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/wanikani-meanings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Wanikani Senses Route */
        post: operations["wanikani_senses_route_api_wanikani_meanings_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/aspect-pair": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aspect Pair */
        post: operations["aspect_pair_api_aspect_pair_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/conjugations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Conjugations
         * @description Each Japanese verb's lines for its Forms field (conjugation.form_lines), or None for an
         *     Entry that isn't a verb in its dictionary form: the MCP's fill_forms asks here.
         */
        post: operations["conjugations_api_conjugations_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/pronunciations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Pronunciations
         * @description Each entry's IPA and where it's from (ipa.SOURCE_*), or None when there is none to show (a
         *     phrase, a word the table lacks, a Thai compound whose parts don't agree with its
         *     romanization): the MCP's fill_pronunciation asks here. It asks Claude for a word's IPA only
         *     when `ask_claude` is set, and then only for a single word the tables lack, once (ai_ipa.py);
         *     `claude` says how that went: "not asked", "ok", "off" (no key on the server) or "failed".
         */
        post: operations["pronunciations_api_pronunciations_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/reading-lines": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Reading Lines Route
         * @description Lines from texts read that use each word, for a card's answer side. Never writes to Anki
         *     or grades a card: it only reads the snapshot of the deck and the texts read.
         */
        post: operations["reading_lines_route_api_reading_lines_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/glosses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Glosses
         * @description Never writes to Anki or grades a card: it only reads the snapshot of the deck.
         */
        post: operations["glosses_api_glosses_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/progress": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Progress */
        get: operations["progress_api_progress_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/input-time": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Input Time
         * @description Time spent reading and listening in each language over the last week, most first, for
         *     the home's This week card. It reports only: it sets no goal and nothing reads it.
         */
        get: operations["input_time_api_input_time_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/exposure-effect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Stretch Exposure Effect
         * @description Whether stretch words were remembered better at their next review than similar words
         *     that weren't (exposure_effect.py): an association from the log, not a controlled test.
         */
        get: operations["stretch_exposure_effect_api_exposure_effect_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/costs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Costs */
        get: operations["costs_api_costs_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/speaking": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Log Speaking
         * @description Keeps time spent speaking, for the weekly review.
         */
        post: operations["log_speaking_api_speaking_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/heard-media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Log Heard
         * @description Keeps time a video or an episode played, which counts as listening.
         */
        post: operations["log_heard_api_heard_media_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/misses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add Misses
         * @description Keeps what went wrong on the phone (a reason given on Again, a Forms practice miss), each
         *     key once, for the weekly review.
         */
        post: operations["add_misses_api_misses_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/week": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Week
         * @description A study week in a language, from `start` (the phone's start of its study week, an ISO time
         *     with its offset) for seven days: time spent reading, listening and speaking, the phone's
         *     misses (reasons given on Again, Forms practice), the grammar points missed most, and what
         *     the journal, Situations, Sentences, One-minute talk and Replying cards corrected.
         */
        get: operations["get_week_api_week_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Grammar */
        get: operations["get_grammar_api_grammar_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/choices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Grammar Choices */
        get: operations["get_grammar_choices_api_grammar_choices_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/drills": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Drill */
        post: operations["drill_api_drills_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/forms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Forms
         * @description The primers for a language's word forms (the chip on a word's popup opens one). Static:
         *     nothing here asks Claude.
         */
        get: operations["get_forms_api_forms_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/answers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Grammar Answers
         * @description Practice answers from the phone, so rotation can tell when a point is learned. Sent again
         *     after a failure, so one already kept is skipped; a point this server doesn't know is too.
         */
        post: operations["grammar_answers_api_grammar_answers_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/written": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Grammar Written
         * @description The grammar points Claude wrote (written_points.py), every language's, in the catalog's
         *     own fields, for the app to put beside the catalog it bundles.
         */
        get: operations["grammar_written_api_grammar_written_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/rotations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Grammar Rotations
         * @description The language's automatic grammar swaps not closed or undone yet, for the shelf.
         */
        get: operations["grammar_rotations_api_grammar_rotations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/rotations/{rotation_id}/dismiss": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dismiss Rotation */
        post: operations["dismiss_rotation_api_grammar_rotations__rotation_id__dismiss_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/rotations/{rotation_id}/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Undo Rotation */
        post: operations["undo_rotation_api_grammar_rotations__rotation_id__undo_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/{point_id}/lesson": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Grammar Lesson */
        get: operations["get_grammar_lesson_api_grammar__point_id__lesson_get"];
        put?: never;
        /**
         * Rewrite Grammar Lesson
         * @description Writes the lesson's examples again (after a failure, or for fresh ones).
         */
        post: operations["rewrite_grammar_lesson_api_grammar__point_id__lesson_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/{point_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Grammar Point */
        get: operations["get_grammar_point_api_grammar__point_id__get"];
        /** Choose Grammar */
        put: operations["choose_grammar_api_grammar__point_id__put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/stretch": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set Grammar Stretch */
        put: operations["set_grammar_stretch_api_grammar_stretch_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/difficulty": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Difficulty
         * @description Text difficulty for the current language (Settings: Harder 93%, Standard 95% or Easier
         *     97% known words), from the next text written. Answers as `next` in GET /api/progress does.
         */
        put: operations["set_difficulty_api_difficulty_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/grammar/level": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set Grammar Level */
        put: operations["set_grammar_level_api_grammar_level_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/known": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Known Share
         * @description How much of each episode the deck knows, as its preview says, for a show's list to tag
         *     and sort by (docs/read-and-listen/architecture.md, "How much you'd know"). Reads the
         *     transcripts and pays for nothing. Kept until the deck's snapshot changes.
         */
        post: operations["known_share_api_podcasts_known_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Search
         * @description Shows matching `term` in Apple's podcast directory, in the language's storefront.
         */
        get: operations["search_api_podcasts_search_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/episodes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Episodes
         * @description A show's episodes, newest first, from a feed's link or an Apple Podcasts link.
         */
        post: operations["episodes_api_podcasts_episodes_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/transcribe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Start Transcribe
         * @description Has Azure transcribe an episode with no transcript, in the background, and with `add`
         *     then adds it to Listen; ask /api/podcasts/transcript until it's ready. Its cost is kept in
         *     `call_costs` ("transcribe").
         */
        post: operations["start_transcribe_api_podcasts_transcribe_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/transcript": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Transcript State */
        get: operations["transcript_state_api_podcasts_transcript_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview */
        post: operations["preview_api_podcasts_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add */
        post: operations["add_api_podcasts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/follows": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Followed
         * @description The shows being followed, with the episode each was last seen at.
         */
        get: operations["followed_api_podcasts_follows_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/follow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Follow
         * @description Follows a show, named from its own feed so the phone can't misname one. Following a show
         *     already followed only brings it up to date.
         */
        post: operations["follow_api_podcasts_follow_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/unfollow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Unfollow */
        post: operations["unfollow_api_podcasts_unfollow_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/move": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Move
         * @description Lists a followed show under another language, for one followed in the wrong one. What
         *     is prepared automatically from it is prepared in that language from now on.
         */
        post: operations["move_api_podcasts_move_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/podcasts/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Seen
         * @description A followed show was opened: its new episodes are counted from `guid` on.
         */
        post: operations["seen_api_podcasts_seen_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/photos/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Read Photo Text
         * @description The text in a photo in the language, read by Claude, one entry per line. Nothing is
         *     stored but the call's cost.
         */
        post: operations["read_photo_text_api_photos_read_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/texts/{text_id}/lines/{line}/clip": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Line Clip
         * @description A podcast's line is cut from the episode, leveled, and kept on disk after the first
         *     time. A line of a text Read & Listen wrote is its own recording. A video's line has none:
         *     YouTube's player doesn't let its sound be taken.
         */
        get: operations["line_clip_api_texts__text_id__lines__line__clip_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/shelf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Shelf
         * @description Which of a playlist's videos are on the shelf already, so the list can say so.
         */
        post: operations["shelf_api_videos_shelf_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/follows": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Followed
         * @description The channels and playlists being followed, with the videos each listed when last opened.
         */
        get: operations["followed_api_videos_follows_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/follow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Follow
         * @description Follows a channel or a playlist; one already followed is only brought up to date.
         */
        post: operations["follow_api_videos_follow_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/unfollow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Unfollow */
        post: operations["unfollow_api_videos_unfollow_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Seen
         * @description A followed channel or playlist was opened: its new videos are counted from `seen` on.
         */
        post: operations["seen_api_videos_seen_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview */
        post: operations["preview_api_videos_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/videos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add */
        post: operations["add_api_videos_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/marks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Marks
         * @description Every mark of a kind (of one show's episodes, with `source`), the latest first.
         */
        get: operations["list_marks_api_marks_get"];
        put?: never;
        /**
         * Set Marks
         * @description Marks videos watched or episodes played, or takes the marks off.
         */
        post: operations["set_marks_api_marks_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/media": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Media
         * @description The videos or episodes made into texts that are on the shelf, newest first.
         */
        get: operations["media_api_media_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/vocab-check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Vocab Check
         * @description The vocabulary check's questions for a language (vocab_check.py). `state` is "ready" with
         *     the `items`, "preparing" while Claude writes them (ask again in a few seconds), "failed"
         *     when it couldn't (not asked again for `VOCAB_RETRY`), or "unavailable" with no Claude key.
         */
        get: operations["get_vocab_check_api_vocab_check_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/note-queue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Note Queue
         * @description The queued words (note_queue.py). Also the way a pass starts again after the server
         *     restarted, or a failed word's wait is over.
         */
        get: operations["get_note_queue_api_note_queue_get"];
        put?: never;
        /** Add To Note Queue */
        post: operations["add_to_note_queue_api_note_queue_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/note-queue/{note_id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retry Queued Note */
        post: operations["retry_queued_note_api_note_queue__note_id__retry_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/note-queue/{note_id}/use-draft": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Use Queued Draft
         * @description Makes a failed word's draft its note, ready to review, romanization as Claude wrote it.
         */
        post: operations["use_queued_draft_api_note_queue__note_id__use_draft_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/note-queue/{note_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove Queued Note */
        delete: operations["remove_queued_note_api_note_queue__note_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/word-lookup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Look Up
         * @description Words for a meaning typed in English (Quick add's "Don't know the word?"). Only returns
         *     words: a picked one is queued like any other.
         */
        post: operations["look_up_api_word_lookup_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/unit-cards": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Get Unit Cards
         * @description What a unit's Listening or Replying card asks, written in the background the first time it's
         *     asked for. Reads nothing of the deck but its words, and grades nothing.
         */
        post: operations["get_unit_cards_api_unit_cards_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/unit-cards/reply": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Check Reply
         * @description The learner's answer to a Replying card's line, corrected, and what the person says back. A
         *     correction is kept with the others (corrections.py). Never grades a card.
         */
        post: operations["check_reply_api_unit_cards_reply_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/word-suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Word Suggestions
         * @description Reads the snapshot of the deck only, and for English may ask Claude for rare words (a
         *     call only when the kept ones run short): nothing here adds a note or grades a card. A word
         *     saved since the snapshot was read can still be listed; the app leaves out what its own
         *     copy of the deck already has.
         */
        get: operations["get_word_suggestions_api_word_suggestions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/word-suggestions/dismiss": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dismiss Word
         * @description Not interested: the word isn't suggested for the language again.
         */
        post: operations["dismiss_word_api_word_suggestions_dismiss_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AbilityOut */
        AbilityOut: {
            /** Speeds */
            speeds: components["schemas"]["ReadingSpeedOut"][];
            /** By Ear */
            by_ear: components["schemas"]["EarWeekOut"][];
        };
        /** AskCardIn */
        AskCardIn: {
            /** Language */
            language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
            /** Front */
            front: string;
            /** Back */
            back: string;
            /**
             * Details
             * @default
             */
            details: string;
            /** Turns */
            turns: components["schemas"]["CardTurnIn"][];
        };
        /** AskPhraseIn */
        AskPhraseIn: {
            /** Phrase */
            phrase: string;
            /** Turns */
            turns: components["schemas"]["PhraseTurnIn"][];
            /**
             * In Language
             * @default false
             */
            in_language: boolean;
            /** To Line */
            to_line?: number | null;
        };
        /** AskSituationPhraseIn */
        AskSituationPhraseIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Scene */
            scene: string;
            /** Name */
            name: string;
            /** Lines */
            lines: components["schemas"]["PhraseLineIn"][];
            /** Index */
            index: number;
            /**
             * In Correction
             * @default false
             */
            in_correction: boolean;
            /** Phrase */
            phrase: string;
            /**
             * Simple
             * @default false
             */
            simple: boolean;
            /**
             * In Language
             * @default false
             */
            in_language: boolean;
            /** Turns */
            turns: components["schemas"]["PhraseTurnIn"][];
        };
        /** AspectIn */
        AspectIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Word */
            word: string;
            /**
             * Line
             * @default
             */
            line: string;
        };
        /** AttemptIn */
        AttemptIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "translate" | "frame";
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Attempt */
            attempt: string;
            /**
             * Meaning
             * @default
             */
            meaning: string;
            /**
             * English
             * @default
             */
            english: string;
            /**
             * Reference
             * @default
             */
            reference: string;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /**
             * Keep
             * @default false
             */
            keep: boolean;
        };
        /**
         * AutoOut
         * @description The month's limit, what's been spent of it, and which are set to prepare new ones.
         */
        AutoOut: {
            /** Limit Usd */
            limit_usd: number;
            /** Spent Usd */
            spent_usd: number;
            /** Sources */
            sources: components["schemas"]["AutoSourceOut"][];
        };
        /**
         * AutoPreparedOut
         * @description A text automatic preparing made, finished and ready to read or listen to.
         */
        AutoPreparedOut: {
            /** Id */
            id: number;
            /** Title */
            title: string;
            /** Source */
            source: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "episode" | "video";
            /**
             * At
             * Format: date-time
             */
            at: string;
        };
        /** AutoRecentOut */
        AutoRecentOut: {
            /** Texts */
            texts: components["schemas"]["AutoPreparedOut"][];
        };
        /** AutoSourceIn */
        AutoSourceIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "channel" | "playlist";
            /** Source */
            source: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** On */
            on: boolean;
            /** There */
            there?: string[];
        };
        /** AutoSourceOut */
        AutoSourceOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "channel" | "playlist";
            /** Source */
            source: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** AutoVideoIn */
        AutoVideoIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "channel" | "playlist";
            /** Source */
            source: string;
            /** Link */
            link: string;
            captions?: components["schemas"]["CaptionsIn"] | null;
            /** Refused */
            refused?: string | null;
        };
        /** AutoVideoOut */
        AutoVideoOut: {
            /** Outcome */
            outcome: string;
            /** Id */
            id: number | null;
        };
        /** BookAddedOut */
        BookAddedOut: {
            /** Id */
            id: number;
        };
        /** BookIn */
        BookIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Title */
            title: string;
            /**
             * Author
             * @default
             */
            author: string;
            /** Chapters */
            chapters: components["schemas"]["ChapterIn"][];
        };
        /**
         * CaptionsIn
         * @description The subtitles the phone read from YouTube (src/reader/youtubeCaptions.ts). YouTube refuses a
         *     server's address, so the phone asks and the server only reads what it's given.
         */
        CaptionsIn: {
            /** Title */
            title: string;
            /** Channel */
            channel: string;
            /** Generated */
            generated: boolean;
            /** Cues */
            cues: components["schemas"]["CueIn"][];
            /**
             * Description
             * @default
             */
            description: string;
            /**
             * Published
             * @default
             */
            published: string;
        };
        /** CardTurnIn */
        CardTurnIn: {
            /**
             * Role
             * @enum {string}
             */
            role: "user" | "assistant";
            /** Content */
            content: string;
        };
        /**
         * CastChoice
         * @description The voice and pitch (a percent change) for one kind of story character.
         */
        CastChoice: {
            /** Voice */
            voice: string;
            /** Pitch */
            pitch: number;
        };
        /** CastSampleIn */
        CastSampleIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Voice */
            voice: string;
            /**
             * Pitch
             * @default 0
             */
            pitch: number;
            /**
             * Gender
             * @default female
             * @enum {string}
             */
            gender: "male" | "female";
        };
        /** CastSceneIn */
        CastSceneIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** ChapterIn */
        ChapterIn: {
            /** Title */
            title: string;
            /** Text */
            text: string;
        };
        /** ChapterOpenIn */
        ChapterOpenIn: {
            /** Listen */
            listen: boolean;
        };
        /** ChapterPreviewOut */
        ChapterPreviewOut: {
            /** Characters */
            characters: number;
            /** Coverage */
            coverage: number;
            /** New Count */
            new_count: number;
            /** New Words */
            new_words: string[];
            /** Parts */
            parts: number;
            /** Minutes */
            minutes: number;
            /** Read Usd */
            read_usd: number;
            /** Listen Usd */
            listen_usd: number;
        };
        /** ChoiceIn */
        ChoiceIn: {
            /** Choice */
            choice: number;
        };
        /** ClearWord */
        ClearWord: {
            /** Word */
            word: string;
        };
        /** CompoundPart */
        CompoundPart: {
            /** Word */
            word: string;
            /** Rank */
            rank: number;
        };
        /** ConjugationsIn */
        ConjugationsIn: {
            /** Verbs */
            verbs: components["schemas"]["VerbIn"][];
        };
        /**
         * ConversationIn
         * @description What the app says of a conversation. Only what it's listed by is checked: the rest is read by
         *     Claude as it came, so a newer app can say more without this changing.
         */
        ConversationIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * At
             * Format: date-time
             */
            at: string;
            /** Title */
            title: string;
            /**
             * Hands Free
             * @default false
             */
            hands_free: boolean;
            /** Told */
            told?: {
                [key: string]: unknown;
            };
            /** Lines */
            lines: {
                [key: string]: unknown;
            }[];
            /** Feedback */
            feedback: {
                [key: string]: unknown;
            };
        };
        /** ConversationOut */
        ConversationOut: {
            /** Context */
            context: string;
            /** People */
            people: components["schemas"]["PersonOut"][];
            /** Lines */
            lines: components["schemas"]["SaidOut"][];
            /** Question */
            question: string;
            /** Choices */
            choices: string[];
            /** Answer */
            answer: number;
            /** Line */
            line: number;
            /** Why */
            why: string;
        };
        /** CorrectionOut */
        CorrectionOut: {
            /** Id */
            id: number;
            /**
             * Source
             * @enum {string}
             */
            source: "situations" | "sentences" | "talk" | "replies";
            /** Name */
            name: string;
            /** Written */
            written: string;
            /** Corrected */
            corrected: string;
            /** Note */
            note: string;
            /** At */
            at: string;
            /**
             * Times
             * @default 1
             */
            times: number;
            /**
             * Right
             * @default 0
             */
            right: number;
            /** Case */
            case?: string | null;
            /**
             * English
             * @default
             */
            english: string;
        };
        /** CorrectionsOut */
        CorrectionsOut: {
            /** Corrections */
            corrections: components["schemas"]["CorrectionOut"][];
        };
        /** CueIn */
        CueIn: {
            /** Start */
            start: number;
            /** Duration */
            duration: number;
            /** Text */
            text: string;
        };
        /** DifficultyIn */
        DifficultyIn: {
            /**
             * Level
             * @enum {string}
             */
            level: "harder" | "standard" | "easier";
        };
        /** DismissWordIn */
        DismissWordIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Word */
            word: string;
        };
        /** DrawIn */
        DrawIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Things */
            things: components["schemas"]["ThingToDraw"][];
        };
        /** DrawOut */
        DrawOut: {
            /** Drawings */
            drawings: {
                [key: string]: string;
            };
        };
        /**
         * DrawnThing
         * @description A thing in a picture, as the app drew it. One this server doesn't know is left out.
         */
        DrawnThing: {
            /** Thing */
            thing: string;
            /**
             * Place
             * @default
             * @enum {string}
             */
            place: "" | "on" | "under" | "in";
            /**
             * Of
             * @default
             */
            of: string;
            /**
             * State
             * @default
             */
            state: string;
            /**
             * Color
             * @default
             */
            color: string;
            /** Waiting */
            waiting?: boolean | null;
            /** Wear */
            wear?: {
                [key: string]: string;
            } | null;
        };
        /**
         * DrillCue
         * @description What's on the pad to answer with: a drawing by name, or a word and what it means.
         */
        DrillCue: {
            /** Drawing */
            drawing: string;
            /** Word */
            word: string;
            /** English */
            english: string;
        };
        /** DrillIn */
        DrillIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Uses */
            uses: components["schemas"]["DrillUse"][];
            /** Each */
            each: number;
            /** Mixed */
            mixed: number;
            /** Avoid */
            avoid?: string[];
        };
        /** DrillOut */
        DrillOut: {
            /** Rounds */
            rounds: components["schemas"]["DrillRound"][];
            /** Drawings */
            drawings: {
                [key: string]: string;
            };
        };
        /** DrillRound */
        DrillRound: {
            /** Use */
            use: string;
            /** Mixed */
            mixed: boolean;
            /**
             * Kind
             * @enum {string}
             */
            kind: "picture" | "change" | "join" | "free";
            /** Ask */
            ask: string;
            /** Ask English */
            ask_english: string;
            /** Tell */
            tell: string;
            /** Cues */
            cues: components["schemas"]["DrillCue"][];
            /** Answer */
            answer: string;
            /** Answer English */
            answer_english: string;
            /** Also */
            also: string[];
            /** Glosses */
            glosses: {
                [key: string]: string;
            };
            /** Words */
            words: {
                [key: string]: unknown;
            }[];
        };
        /** DrillSentence */
        DrillSentence: {
            /** Thai */
            thai: string;
            /** English */
            english: string;
        };
        /**
         * DrillTurnRound
         * @description One round of a drill, as tutor_drill.py wrote it, with the use it's for in `word` and `use`.
         */
        DrillTurnRound: {
            /** Id */
            id: number;
            /**
             * Kind
             * @enum {string}
             */
            kind: "picture" | "change" | "join" | "free";
            /** Word */
            word: string;
            /** Use */
            use: string;
            ask: components["schemas"]["DrillSentence"];
            answer: components["schemas"]["DrillSentence"];
            /** Also */
            also?: string[];
            /** Glosses */
            glosses?: {
                [key: string]: string;
            };
        };
        /**
         * DrillUse
         * @description One thing a word is used for: `word` is what has to be said, `where` where it goes.
         */
        DrillUse: {
            /** Key */
            key: string;
            /** Word */
            word: string;
            /** Means */
            means: string;
            /** Text */
            text: string;
            /** English */
            english: string;
            /** Where */
            where: string;
        };
        /** DrillUsesIn */
        DrillUsesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Typed */
            typed: string;
        };
        /** DrillUsesOut */
        DrillUsesOut: {
            /** Word */
            word: string;
            /** Means */
            means: string;
            /** Uses */
            uses: components["schemas"]["DrillUse"][];
        };
        /** DrillsIn */
        DrillsIn: {
            /** Points */
            points: string[];
            /**
             * Count
             * @default 10
             */
            count: number;
        };
        /** EarOut */
        EarOut: {
            text: components["schemas"]["EarTextOut"] | null;
        };
        /** EarTextIn */
        EarTextIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** EarTextOut */
        EarTextOut: {
            /** Id */
            id: number;
            /** Title */
            title: string;
            /** Lines */
            lines: number;
        };
        /** EarWeekOut */
        EarWeekOut: {
            /** Weeks Ago */
            weeks_ago: number;
            /** Right */
            right: number;
            /** Asked */
            asked: number;
        };
        /** EpisodeIn */
        EpisodeIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Feed */
            feed: string;
            /** Guid */
            guid: string;
        };
        /** EpisodeOut */
        EpisodeOut: {
            /** Guid */
            guid: string;
            /** Title */
            title: string;
            /** Published */
            published: string | null;
            /** Seconds */
            seconds: number | null;
            /** Transcript */
            transcript: boolean;
            /**
             * Transcribed
             * @default false
             */
            transcribed: boolean;
            /** Transcribe Usd */
            transcribe_usd?: number | null;
            /** Translate Usd */
            translate_usd?: number | null;
            /** Text Id */
            text_id?: number | null;
            /**
             * Preparing
             * @default false
             */
            preparing: boolean;
            /**
             * Marked
             * @default false
             */
            marked: boolean;
            /**
             * Audio
             * @default
             */
            audio: string;
        };
        /** EpisodesOut */
        EpisodesOut: {
            show: components["schemas"]["ShowOut"];
            /** Episodes */
            episodes: components["schemas"]["EpisodeOut"][];
            /** Picked */
            picked: string | null;
        };
        /** ExpectOut */
        ExpectOut: {
            question: components["schemas"]["LineOut"];
            answer: components["schemas"]["LineOut"];
        };
        /** ExplainIn */
        ExplainIn: {
            /**
             * Simple
             * @default false
             */
            simple: boolean;
            /**
             * In Language
             * @default false
             */
            in_language: boolean;
        };
        /** FeedIn */
        FeedIn: {
            /** Feed */
            feed: string;
        };
        /** FixCardIn */
        FixCardIn: {
            /** Language */
            language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
            /** Fields */
            fields: {
                [key: string]: string;
            };
            /** Reason */
            reason: string;
            /**
             * Note
             * @default
             */
            note: string;
            /** Chat */
            chat?: components["schemas"]["CardTurnIn"][];
        };
        /** FollowIn */
        FollowIn: {
            /** Feed */
            feed: string;
            /** Seen Guid */
            seen_guid: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** FollowOut */
        FollowOut: {
            /** Title */
            title: string;
            /** Author */
            author: string;
            /** Feed */
            feed: string;
            /** Artwork */
            artwork: string;
            /** Seen Guid */
            seen_guid: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** FollowRef */
        FollowRef: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "channel" | "playlist";
            /** Source */
            source: string;
        };
        /** FollowsOut */
        FollowsOut: {
            /** Shows */
            shows: components["schemas"]["FollowOut"][];
        };
        /** FormExplainIn */
        FormExplainIn: {
            /** Word */
            word: string;
            /** Lemma */
            lemma: string;
            /** Form */
            form: string;
            /**
             * Helper
             * @default
             */
            helper: string;
        };
        /** FoundWordOut */
        FoundWordOut: {
            /** Entry */
            entry: string;
            /** Meaning */
            meaning: string;
            /** Note */
            note: string;
        };
        /** FrameIn */
        FrameIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** FrankiCountsIn */
        FrankiCountsIn: {
            /** Due */
            due: number;
            /** New */
            new: number;
        };
        /** FrankiCramIn */
        FrankiCramIn: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Date */
            date: string;
            /**
             * Ends At
             * Format: date-time
             */
            ends_at: string;
            /** Practiced At */
            practiced_at?: string | null;
            /** Finished At */
            finished_at?: string | null;
            next_step?: components["schemas"]["FrankiStepIn"] | null;
        };
        /** FrankiCramsIn */
        FrankiCramsIn: {
            /** Crams */
            crams: components["schemas"]["FrankiCramIn"][];
        };
        /** FrankiStepIn */
        FrankiStepIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "plan" | "start" | "practice" | "listen" | "rehearse" | "lesson" | "finish" | "done";
            /** Text */
            text: string;
            /** On */
            on: string;
            /** Tomorrow */
            tomorrow?: ("plan" | "start" | "practice" | "listen" | "rehearse" | "lesson" | "finish" | "done") | null;
        };
        /** FrankiWaniKaniBatchIn */
        FrankiWaniKaniBatchIn: {
            /**
             * At
             * Format: date-time
             */
            at: string;
            /** Count */
            count: number;
        };
        /** FrankiWaniKaniIn */
        FrankiWaniKaniIn: {
            /** Reviews Now */
            reviews_now: number;
            /** Upcoming */
            upcoming: components["schemas"]["FrankiWaniKaniBatchIn"][];
            /** Lessons Now */
            lessons_now: number;
            /** Lessons Done */
            lessons_done: number;
            /** Apprentice */
            apprentice?: number | null;
        };
        /** GivenIn */
        GivenIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** GlossSentence */
        GlossSentence: {
            /** Text */
            text: string;
            /**
             * English
             * @default
             */
            english: string;
            /**
             * Parts
             * @default false
             */
            parts: boolean;
        };
        /** GlossesIn */
        GlossesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Sentences */
            sentences: components["schemas"]["GlossSentence"][];
        };
        /** GrammarAnswerIn */
        GrammarAnswerIn: {
            /** Point */
            point: string;
            /** Drill */
            drill: string;
            /** Kind */
            kind: string;
            /** Correct */
            correct: boolean;
            /** Answered At */
            answered_at: string;
        };
        /** GrammarAnswersIn */
        GrammarAnswersIn: {
            /** Answers */
            answers: components["schemas"]["GrammarAnswerIn"][];
        };
        /** GrammarChoice */
        GrammarChoice: {
            /**
             * State
             * @enum {string}
             */
            state: "practice" | "avoid" | "normal" | "unset";
        };
        /** GrammarLevelIn */
        GrammarLevelIn: {
            /** Through */
            through: number;
        };
        /** GrammarMissesOut */
        GrammarMissesOut: {
            /** Point */
            point: string;
            /** Name */
            name: string;
            /** Misses */
            misses: number;
            /** Asked */
            asked: number;
        };
        /** GrammarStretchIn */
        GrammarStretchIn: {
            /** Uses */
            uses: number;
        };
        /** GrammarTopicIn */
        GrammarTopicIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Title */
            title: string;
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /**
         * HeardIn
         * @description Where a word added from a text was heard (store.QueuedHeard): its note's Source, and the
         *     text and line its clip is cut from (both left out when the line has none, as a video's).
         */
        HeardIn: {
            /** Source */
            source: string;
            /** Text Id */
            text_id?: number | null;
            /** Line */
            line?: number | null;
            /**
             * Tag
             * @default
             */
            tag: string;
        };
        /**
         * HeardMediaIn
         * @description Time a video or a podcast episode played, sent as it stops.
         */
        HeardMediaIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Kind
             * @enum {string}
             */
            kind: "video" | "podcast";
            /** Seconds */
            seconds: number;
            /** Key */
            key: string;
        };
        /** JournalCheckIn */
        JournalCheckIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Text */
            text: string;
            /**
             * Prompt
             * @default
             */
            prompt: string;
            /** Entry Id */
            entry_id?: number | null;
            /** Key */
            key?: string | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
        };
        /** JournalCheckOut */
        JournalCheckOut: {
            /**
             * Verdict
             * @enum {string}
             */
            verdict: "right" | "almost" | "wrong";
            /** Sentences */
            sentences: components["schemas"]["JournalSentenceOut"][];
            /** Filled */
            filled: components["schemas"]["JournalFilledOut"][];
        };
        /** JournalEntryOut */
        JournalEntryOut: {
            /** Id */
            id: number;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Prompt */
            prompt: string;
            /** Text */
            text: string;
            /** Tries */
            tries: number;
            /** Created At */
            created_at: string;
            check: components["schemas"]["JournalCheckOut"];
        };
        /** JournalFilledOut */
        JournalFilledOut: {
            /** English */
            english: string;
            /** Word */
            word: string;
        };
        /** JournalHomeOut */
        JournalHomeOut: {
            /** Entries */
            entries: components["schemas"]["JournalSummaryOut"][];
            /** Kinds */
            kinds: components["schemas"]["JournalKindOut"][];
            idea: components["schemas"]["JournalIdeaOut"];
            /** Checks */
            checks: boolean;
        };
        /** JournalIdeaOut */
        JournalIdeaOut: {
            /** Prompt */
            prompt: string;
            /** Words */
            words: components["schemas"]["JournalIdeaWordOut"][];
        };
        /** JournalIdeaWordOut */
        JournalIdeaWordOut: {
            /** Word */
            word: string;
            /** Meaning */
            meaning: string;
        };
        /** JournalKindOut */
        JournalKindOut: {
            /** Group */
            group: string;
            /** Kind */
            kind: string;
            /** Name */
            name: string;
            /** Point */
            point: string | null;
            /** Has Card */
            has_card: boolean;
            /** Count */
            count: number;
            /** Was */
            was: string;
            /** Now */
            now: string;
            /** Written */
            written: string;
            /** Corrected */
            corrected: string;
            /** Note */
            note: string;
            /**
             * Source
             * @enum {string}
             */
            source: "journal" | "situations" | "sentences" | "talk" | "replies";
            /** At */
            at: string;
            /** Correction */
            correction?: number | null;
        };
        /** JournalMissesOut */
        JournalMissesOut: {
            /** Kind */
            kind: string;
            /** Name */
            name: string;
            /** Point */
            point: string | null;
            /** Count */
            count: number;
        };
        /** JournalMistakeOut */
        JournalMistakeOut: {
            /** Was */
            was: string;
            /** Now */
            now: string;
            /** Kind */
            kind: string;
            /** Name */
            name: string;
            /** Case */
            case: string | null;
            /** Governor */
            governor: string | null;
            /** Note */
            note: string;
            /** Hint */
            hint: string;
        };
        /** JournalSentenceOut */
        JournalSentenceOut: {
            /** Written */
            written: string;
            /**
             * Verdict
             * @enum {string}
             */
            verdict: "right" | "almost" | "wrong";
            /** Corrected */
            corrected: string;
            /** English */
            english: string;
            /** Mistakes */
            mistakes: components["schemas"]["JournalMistakeOut"][];
        };
        /** JournalSummaryOut */
        JournalSummaryOut: {
            /** Id */
            id: number;
            /** Prompt */
            prompt: string;
            /** Text */
            text: string;
            /** Created At */
            created_at: string;
            /** Sentences */
            sentences: number;
            /** Fixed */
            fixed: number;
        };
        /** KanaReadingIn */
        KanaReadingIn: {
            /** Text */
            text: string;
            /** Reading */
            reading: string;
        };
        /** KnownIn */
        KnownIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Feed */
            feed: string;
            /** Guids */
            guids: string[];
        };
        /** KnownListOut */
        KnownListOut: {
            /** Episodes */
            episodes: components["schemas"]["KnownOut"][];
        };
        /** KnownOut */
        KnownOut: {
            /** Guid */
            guid: string;
            /** Coverage */
            coverage: number | null;
        };
        /** LessonIn */
        LessonIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Scene */
            scene: string;
            /** Narrator */
            narrator?: string | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /** Register */
            register?: ("casual" | "everyday" | "formal") | null;
            /** Phrases */
            phrases?: components["schemas"]["GivenIn"][] | null;
        };
        /** LevelBand */
        LevelBand: {
            /** Start */
            start: number;
            /** End */
            end: number;
            /** Known */
            known: number;
        };
        /** LevelDayOut */
        LevelDayOut: {
            /** Day */
            day: string;
            /** Known Top */
            known_top: number;
            /** Speech */
            speech: number | null;
        };
        /** LevelOut */
        LevelOut: {
            /** Top */
            top: number;
            /** Known Top */
            known_top: number;
            /** Speech */
            speech: number | null;
            /** Studied */
            studied: number;
            /** Bands */
            bands: components["schemas"]["LevelBand"][];
            /** History */
            history: components["schemas"]["LevelDayOut"][];
        };
        /** LineOut */
        LineOut: {
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** LinkIn */
        LinkIn: {
            /** Link */
            link: string;
            /** Language */
            language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
        };
        /** ListenIn */
        ListenIn: {
            /** Key */
            key?: string | null;
            /** Seconds */
            seconds?: number | null;
        };
        /** MarkChangedOut */
        MarkChangedOut: {
            /** Changed */
            changed: number;
        };
        /** MarkIn */
        MarkIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
            /**
             * Reason
             * @enum {string}
             */
            reason: "again" | "slow";
        };
        /** MarkOut */
        MarkOut: {
            /** Source */
            source: string;
            /** Item */
            item: string;
            /** Marked At */
            marked_at: string;
        };
        /** MarksOut */
        MarksOut: {
            /** Marks */
            marks: components["schemas"]["MarkOut"][];
        };
        /** MediaMarkIn */
        MediaMarkIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "video" | "episode";
            /**
             * Source
             * @default
             */
            source: string;
            /** Items */
            items: string[];
            /** On */
            on: boolean;
        };
        /** MissCountOut */
        MissCountOut: {
            /** Source */
            source: string;
            /** Reason */
            reason: string;
            /** Count */
            count: number;
        };
        /** MissIn */
        MissIn: {
            /** Key */
            key: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Source
             * @enum {string}
             */
            source: "card" | "forms";
            /** Reason */
            reason: string;
            /** At */
            at: string;
        };
        /** MissesIn */
        MissesIn: {
            /** Misses */
            misses: components["schemas"]["MissIn"][];
        };
        /** MnemonicIn */
        MnemonicIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Entry */
            entry: string;
            /** Meaning */
            meaning: string;
            /**
             * Transliteration
             * @default
             */
            transliteration: string;
            /**
             * Context
             * @default
             */
            context: string;
        };
        /** MoveIn */
        MoveIn: {
            /** Feed */
            feed: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
        };
        /** NativeFindIn */
        NativeFindIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Words */
            words: string[];
        };
        /** NativeFindOut */
        NativeFindOut: {
            /** Results */
            results: components["schemas"]["NativeWordOut"][];
            /** Pending */
            pending: string[];
        };
        /** NativeRecordingOut */
        NativeRecordingOut: {
            /** Title */
            title: string;
            /**
             * Source
             * @enum {string}
             */
            source: "lingualibre" | "wiktionary";
            /** Speaker */
            speaker: string;
            /** License */
            license: string;
            /** License Url */
            license_url: string;
            /** Page Url */
            page_url: string;
            /** Credit */
            credit: string;
        };
        /** NativeWordOut */
        NativeWordOut: {
            /** Word */
            word: string;
            /** Recordings */
            recordings: components["schemas"]["NativeRecordingOut"][];
        };
        /** NewTopic */
        NewTopic: {
            /** Name */
            name: string;
        };
        /** NewVideosIn */
        NewVideosIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "podcast" | "channel" | "playlist";
            /** Source */
            source: string;
            /** Ids */
            ids: string[];
        };
        /** NewVideosOut */
        NewVideosOut: {
            /** Ids */
            ids: string[];
            /** Room */
            room: boolean;
        };
        /** NextIn */
        NextIn: {
            /** Words */
            words?: string[];
            /**
             * About
             * @default
             */
            about: string;
        };
        /** NotMistakeIn */
        NotMistakeIn: {
            /** Dismissed */
            dismissed: boolean;
        };
        /** NotMistakeOut */
        NotMistakeOut: {
            /** Earlier */
            earlier: components["schemas"]["WentOut"][];
        };
        /** NoteQueueIn */
        NoteQueueIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Deck */
            deck: string;
            /** Entries */
            entries: components["schemas"]["QueuedEntry"][];
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
        };
        /** OpenerOut */
        OpenerOut: {
            /** Who */
            who: string;
            /**
             * Gender
             * @enum {string}
             */
            gender: "male" | "female";
            /** Voice */
            voice: string;
            /** Place */
            place: string;
            /** Text */
            text: string;
            /** English */
            english: string;
            /** Example */
            example: string;
            /** Example English */
            example_english: string;
            /** Reply */
            reply: string;
            /** Reply English */
            reply_english: string;
        };
        /** OwnAddedOut */
        OwnAddedOut: {
            /** Ids */
            ids: number[];
        };
        /**
         * OwnPreviewOut
         * @description What adding a text would give, before it's added.
         */
        OwnPreviewOut: {
            /** Title */
            title: string;
            /** Coverage */
            coverage: number;
            /** Words */
            words: number;
            /** New Words */
            new_words: string[];
            /** New Count */
            new_count: number;
            /** Lines */
            lines: number;
            /** Parts */
            parts: number;
            /** Characters */
            characters: number;
            /** Seconds */
            seconds: number;
            /** Cost Usd */
            cost_usd: number;
        };
        /** OwnTextIn */
        OwnTextIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Text */
            text: string;
            /**
             * Title
             * @default
             */
            title: string;
        };
        /** PersonOut */
        PersonOut: {
            /** Name */
            name: string;
            /**
             * Gender
             * @enum {string}
             */
            gender: "male" | "female";
            /** Voice */
            voice: string;
        };
        /** PhotoTextIn */
        PhotoTextIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Image */
            image: string;
            /**
             * Media Type
             * @enum {string}
             */
            media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
        };
        /** PhotoTextOut */
        PhotoTextOut: {
            /** Lines */
            lines: string[];
            /** Cost Usd */
            cost_usd: number;
        };
        /** PhraseIn */
        PhraseIn: {
            /** Phrase */
            phrase: string;
            /**
             * Simple
             * @default false
             */
            simple: boolean;
            /**
             * In Language
             * @default false
             */
            in_language: boolean;
            /** To Line */
            to_line?: number | null;
        };
        /**
         * PhraseLineIn
         * @description A line of the conversation: what was said, what it says in English, and for one of the
         *     learner's that needed it, the correction.
         */
        PhraseLineIn: {
            /**
             * Speaker
             * @enum {string}
             */
            speaker: "them" | "you";
            /** Text */
            text: string;
            /**
             * English
             * @default
             */
            english: string;
            /**
             * Corrected
             * @default
             */
            corrected: string;
        };
        /** PhraseOut */
        PhraseOut: {
            /** Text */
            text: string;
            /** Reading */
            reading: string;
            /** English */
            english: string;
        };
        /** PhraseTurnIn */
        PhraseTurnIn: {
            /**
             * Role
             * @enum {string}
             */
            role: "user" | "assistant";
            /** Content */
            content: string;
        };
        /** PhraseWordIn */
        PhraseWordIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** PhrasesIn */
        PhrasesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Topic
             * @default
             */
            topic: string;
            /**
             * Facts
             * @default
             */
            facts: string;
            /**
             * Focus
             * @default
             */
            focus: string;
            /** Words */
            words?: components["schemas"]["PhraseWordIn"][];
            /** Exclude */
            exclude?: string[];
            /** Register */
            register?: ("casual" | "everyday" | "formal") | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
        };
        /** PhrasesOut */
        PhrasesOut: {
            /** Phrases */
            phrases: components["schemas"]["PhraseOut"][];
        };
        /**
         * PictureSpot
         * @description A place in a picture: on, under or in a thing.
         */
        PictureSpot: {
            /**
             * Place
             * @enum {string}
             */
            place: "" | "on" | "under" | "in";
            /** Of */
            of: string;
        };
        /** PlaceIn */
        PlaceIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Place */
            place: string;
            /**
             * Speak
             * @default false
             */
            speak: boolean;
        };
        /** PlaceOut */
        PlaceOut: {
            /** Title */
            title: string;
            /** You */
            you: string;
            /** Who */
            who: string;
            /** Goals */
            goals: string[];
            /** Facts */
            facts: string[];
            stage: components["schemas"]["StageOut"];
            /** Drawings */
            drawings: {
                [key: string]: string;
            };
            /** Made */
            made: string[];
            /** To Draw */
            to_draw: components["schemas"]["ThingToDraw"][];
            /** Ready */
            ready: {
                [key: string]: unknown;
            };
        };
        /** PodcastAddedOut */
        PodcastAddedOut: {
            /** Id */
            id: number;
        };
        /**
         * PodcastPreviewOut
         * @description What adding an episode would give, before it's added.
         */
        PodcastPreviewOut: {
            /** Title */
            title: string;
            /** Show */
            show: string;
            /** Artwork */
            artwork: string;
            /** Seconds */
            seconds: number;
            /** Coverage */
            coverage: number;
            /** Words */
            words: number;
            /** New Words */
            new_words: string[];
            /** New Count */
            new_count: number;
            /** Lines */
            lines: number;
            /** Cost Usd */
            cost_usd: number;
        };
        /** PoolIn */
        PoolIn: {
            /** Id */
            id: string;
            /** Text */
            text: string;
            /** English */
            english: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "cram" | "carried" | "missed" | "fresh" | "deck";
        };
        /** PronunciationIn */
        PronunciationIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Entry */
            entry: string;
            /**
             * Reading
             * @default
             */
            reading: string;
            /**
             * Line
             * @default
             */
            line: string;
        };
        /** PronunciationOut */
        PronunciationOut: {
            /** Ipa */
            ipa: string;
            /** Source */
            source: string;
        };
        /** PronunciationsIn */
        PronunciationsIn: {
            /** Entries */
            entries: components["schemas"]["PronunciationIn"][];
            /**
             * Ask Claude
             * @default false
             */
            ask_claude: boolean;
        };
        /** PronunciationsOut */
        PronunciationsOut: {
            /** Pronunciations */
            pronunciations: (components["schemas"]["PronunciationOut"] | null)[];
            /**
             * Claude
             * @enum {string}
             */
            claude: "not asked" | "ok" | "off" | "failed";
        };
        /** QuestionIn */
        QuestionIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Topic
             * @default
             */
            topic: string;
            /** Turns */
            turns?: components["schemas"]["TurnIn"][];
        };
        /** QuestionOut */
        QuestionOut: {
            /** Question */
            question: string;
        };
        /** QueuedEntry */
        QueuedEntry: {
            /** Entry */
            entry: string;
            /**
             * Meaning
             * @default
             */
            meaning: string;
            heard?: components["schemas"]["HeardIn"] | null;
            wanikani?: components["schemas"]["WaniKaniIn"] | null;
        };
        /** RanksIn */
        RanksIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Words */
            words: string[];
            /**
             * Compounds
             * @default false
             */
            compounds: boolean;
        };
        /** RanksOut */
        RanksOut: {
            /** Ranks */
            ranks: {
                [key: string]: number | null;
            };
            /** Phrases */
            phrases: string[];
            /**
             * Compounds
             * @default {}
             */
            compounds: {
                [key: string]: components["schemas"]["CompoundPart"][];
            };
        };
        /** ReadingIn */
        ReadingIn: {
            /** Rating */
            rating?: ("too_easy" | "about_right" | "too_hard") | null;
            /**
             * Finished
             * @default false
             */
            finished: boolean;
            /**
             * Words Glossed
             * @default []
             */
            words_glossed: string[];
            /**
             * Words Flagged
             * @default []
             */
            words_flagged: string[];
            /** Audio Speed */
            audio_speed?: number | null;
            /**
             * Listen Only
             * @default false
             */
            listen_only: boolean;
            /**
             * Seconds
             * @default 0
             */
            seconds: number;
            /**
             * Listened Seconds
             * @default 0
             */
            listened_seconds: number;
            /** Check Right */
            check_right?: number | null;
            /** Check Asked */
            check_asked?: number | null;
            /** Ear Right */
            ear_right?: number | null;
            /** Ear Asked */
            ear_asked?: number | null;
            /**
             * Quiz Right
             * @default []
             */
            quiz_right: string[];
            /**
             * Quiz Wrong
             * @default []
             */
            quiz_wrong: string[];
        };
        /** ReadingLinesIn */
        ReadingLinesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Words */
            words: string[];
        };
        /** ReadingSpeedOut */
        ReadingSpeedOut: {
            /** Day */
            day: string;
            /** Words A Minute */
            words_a_minute: number;
        };
        /** ReadingsIn */
        ReadingsIn: {
            /** Words */
            words: components["schemas"]["KanaReadingIn"][];
        };
        /** ReplyIn */
        ReplyIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            unit: components["schemas"]["UnitIn"];
            /** Who */
            who: string;
            /** Place */
            place: string;
            /**
             * Gender
             * @enum {string}
             */
            gender: "male" | "female";
            /** Text */
            text: string;
            /** English */
            english: string;
            /** Said */
            said: string;
            /**
             * Spoken
             * @default false
             */
            spoken: boolean;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
        };
        /** ReplyOut */
        ReplyOut: {
            /** Said */
            said: string;
            /** Right */
            right: boolean;
            /** Corrected */
            corrected: string;
            /** Corrected English */
            corrected_english: string;
            /** Note */
            note: string;
            /** Missed */
            missed: boolean;
            /** Reply */
            reply: string;
            /** Reply English */
            reply_english: string;
            mistake: components["schemas"]["TalkMistakeOut"] | null;
            /** Correction */
            correction: number | null;
        };
        /** ReviewIn */
        ReviewIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Narrator */
            narrator?: string | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
        };
        /** SaidOut */
        SaidOut: {
            /** Speaker */
            speaker: number;
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** SceneOut */
        SceneOut: {
            /** Name */
            name: string;
            /** Trip */
            trip: boolean;
        };
        /** ScenesOut */
        ScenesOut: {
            /** Scenes */
            scenes: components["schemas"]["SceneOut"][];
        };
        /** SearchOut */
        SearchOut: {
            /** Shows */
            shows: components["schemas"]["ShowOut"][];
        };
        /** SeenIn */
        SeenIn: {
            /** Feed */
            feed: string;
            /** Guid */
            guid: string;
        };
        /** SenseSentenceIn */
        SenseSentenceIn: {
            /** Ja */
            ja: string;
            /**
             * En
             * @default
             */
            en: string;
        };
        /** SenseWordIn */
        SenseWordIn: {
            /** Id */
            id: number;
            /** Characters */
            characters: string;
            /** Glosses */
            glosses: string[];
            /** Sentences */
            sentences: components["schemas"]["SenseSentenceIn"][];
        };
        /** SensesIn */
        SensesIn: {
            /** Words */
            words: components["schemas"]["SenseWordIn"][];
        };
        /** SensesOut */
        SensesOut: {
            /** Words */
            words: components["schemas"]["SensesWordOut"][];
        };
        /** SensesWordOut */
        SensesWordOut: {
            /** Id */
            id: number;
            /** Meanings */
            meanings: string[];
            /** Sentences */
            sentences: number[];
            /** Labels */
            labels: string[];
        };
        /** SentencesIn */
        SentencesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Count
             * @default 10
             */
            count: number;
        };
        /** SettingsUpdate */
        SettingsUpdate: {
            /** Stretch Words */
            stretch_words?: ("topic" | "any") | null;
            /** Lines */
            lines?: (6 | 8 | 12) | null;
            /** Form */
            form?: ("dialogue" | "story") | null;
            /** Language */
            language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
            /** Decks */
            decks?: {
                [key: string]: string;
            } | null;
            /** Common */
            common?: {
                [key: string]: 0 | 250 | 500 | 1000 | 2000 | 3000 | 5000 | 10000;
            } | null;
            /** Daily Tasks */
            daily_tasks?: {
                [key: string]: "daily" | "rotate" | "off";
            } | null;
            /** Daily Rotate Count */
            daily_rotate_count?: number | null;
            /** Leech Words */
            leech_words?: {
                [key: string]: boolean;
            } | null;
            /** Voices */
            voices?: {
                [key: string]: {
                    [key: string]: string;
                };
            } | null;
            /** Cast */
            cast?: {
                [key: string]: {
                    [key: string]: components["schemas"]["CastChoice"] | null;
                };
            } | null;
            /** Register */
            register?: ("casual" | "everyday" | "formal") | null;
            /** Auto Prepare Usd */
            auto_prepare_usd?: number | null;
        };
        /** SetupOut */
        SetupOut: {
            roles: components["schemas"]["SituationRoles"];
            /** Opening */
            opening: string;
        };
        /** ShelfIn */
        ShelfIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Ids */
            ids: string[];
        };
        /** ShelfMediaListOut */
        ShelfMediaListOut: {
            /** Items */
            items: components["schemas"]["ShelfMediaOut"][];
        };
        /** ShelfMediaOut */
        ShelfMediaOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "video" | "episode";
            /** Text Id */
            text_id: number;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Title */
            title: string;
            /** From Name */
            from_name: string;
            /** Video Id */
            video_id: string | null;
            /** Feed */
            feed: string | null;
            /** Guid */
            guid: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "ready" | "read";
            /** Added At */
            added_at: string;
            /** Finished At */
            finished_at: string | null;
            /** Readings */
            readings: number;
            /** Published */
            published: string | null;
            /** Marked */
            marked: boolean;
        };
        /**
         * ShelfOut
         * @description Which of the videos asked about are on the shelf already.
         */
        ShelfOut: {
            /** Videos */
            videos: components["schemas"]["ShelfVideoOut"][];
            /**
             * Marked
             * @default []
             */
            marked: string[];
        };
        /** ShelfVideoOut */
        ShelfVideoOut: {
            /** Video Id */
            video_id: string;
            /** Text Id */
            text_id: number;
            /** Preparing */
            preparing: boolean;
            /** Watched */
            watched: boolean;
        };
        /** ShowOut */
        ShowOut: {
            /** Title */
            title: string;
            /** Author */
            author: string;
            /** Feed */
            feed: string;
            /** Artwork */
            artwork: string;
            /** Transcripts */
            transcripts?: string | null;
        };
        /**
         * SituationAgain
         * @description A scene done again with the same person (its `roles`, sent from the first turn).
         */
        SituationAgain: {
            /** Last */
            last?: components["schemas"]["SituationLine"][];
            /** Before */
            before?: string[];
            /**
             * Changed
             * @default
             */
            changed: string;
        };
        /**
         * SituationBack
         * @description What's different about someone the learner has met before (regulars.py).
         */
        SituationBack: {
            /** Was */
            was: components["schemas"]["SituationWas"][];
            /** Remembered */
            remembered?: ("name" | "from" | "work" | "loves" | "hates")[];
        };
        /**
         * SituationCounted
         * @description Some of one thing on a lesson's notepad (tutor_lesson.Counted).
         */
        SituationCounted: {
            /** Thing */
            thing: string;
            /** Name */
            name: string;
            /** English */
            english: string;
            /** Count */
            count: number;
            /** Word */
            word: string;
        };
        /**
         * SituationDrill
         * @description A drill with the tutor (drilling.py): the round being answered (none before the first), the one after it (none after
         *     the last), and how much help this one has had.
         */
        SituationDrill: {
            /** Title */
            title: string;
            now?: components["schemas"]["DrillTurnRound"] | null;
            then?: components["schemas"]["DrillTurnRound"] | null;
            /**
             * Help
             * @default 0
             */
            help: number;
            /**
             * Tries
             * @default 0
             */
            tries: number;
            fixed?: components["schemas"]["DrillSentence"] | null;
            /**
             * Turn
             * @default 0
             */
            turn: number;
        };
        /**
         * SituationFix
         * @description One of the learner's lines the tutor has them put right (played.Fix).
         */
        SituationFix: {
            /** Said */
            said: string;
            /** Right */
            right: string;
            /**
             * English
             * @default
             */
            english: string;
        };
        /** SituationFocus */
        SituationFocus: {
            /** Title */
            title: string;
            /**
             * Lead
             * @default
             */
            lead: string;
        };
        /** SituationHeard */
        SituationHeard: {
            /** About */
            about: string;
            /** What */
            what: string;
        };
        /** SituationIn */
        SituationIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Scene */
            scene: string;
            focus?: components["schemas"]["SituationFocus"] | null;
            /** Words */
            words?: string[];
            /** Prepared */
            prepared?: string[];
            roles?: components["schemas"]["SituationRoles"] | null;
            /** Lines */
            lines?: components["schemas"]["SituationLine"][];
            /**
             * Speak
             * @default true
             */
            speak: boolean;
            /** Register */
            register?: ("casual" | "everyday" | "formal") | null;
            /** Partner */
            partner?: ("tutor" | "friend") | null;
            /** Memory */
            memory?: string[];
            /**
             * Remember
             * @default false
             */
            remember: boolean;
            last_night?: components["schemas"]["SituationLastNight"] | null;
            /** Earlier */
            earlier?: number[];
            missing?: components["schemas"]["SituationMissing"] | null;
            /** Looked Up */
            looked_up?: number[];
            /** Checked Off */
            checked_off?: number[];
            /**
             * Partway
             * @default false
             */
            partway: boolean;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            again?: components["schemas"]["SituationAgain"] | null;
            /**
             * Opening
             * @default
             */
            opening: string;
            /**
             * Check From
             * @default 0
             */
            check_from: number;
            picture?: components["schemas"]["SituationPicture"] | null;
        };
        /**
         * SituationLastNight
         * @description The evening at the bar a Just talk call is about, or the lesson or role-play (last_night.py), in English.
         */
        SituationLastNight: {
            /** Again */
            again: boolean;
            /** Facts */
            facts: string[];
            /** Missing */
            missing?: string[];
            /** Shared */
            shared?: string | null;
            /** Lesson */
            lesson?: boolean | null;
            /** Acted */
            acted?: boolean | null;
        };
        /**
         * SituationLesson
         * @description A lesson with a tutor (tutoring.py): the step the learner is answering, and what each answer leads to.
         */
        SituationLesson: {
            /** Topic */
            topic: string;
            /** Words */
            words: string[];
            now: components["schemas"]["SituationMoment"];
            /** After */
            after?: {
                [key: string]: components["schemas"]["SituationMoment"];
            };
            /**
             * Stuck
             * @default false
             */
            stuck: boolean;
            /**
             * Met
             * @default false
             */
            met: boolean;
            /** Settled */
            settled?: number[];
        };
        /** SituationLine */
        SituationLine: {
            /**
             * Speaker
             * @enum {string}
             */
            speaker: "them" | "you";
            /** Text */
            text: string;
            /**
             * Repeat
             * @default false
             */
            repeat: boolean;
            /**
             * About
             * @default
             */
            about: string;
            /**
             * Glass
             * @default
             * @enum {string}
             */
            glass: "" | "learner" | "stranger" | "friend";
            /**
             * Friend
             * @default false
             */
            friend: boolean;
            /**
             * Waiter
             * @default false
             */
            waiter: boolean;
            /**
             * Typed
             * @default false
             */
            typed: boolean;
        };
        /**
         * SituationMeeting
         * @description Someone at the bar (strangers.py), all of it from the app, and where things stand before the next
         *     line.
         */
        SituationMeeting: {
            /** Name */
            name: string;
            /** Spelled */
            spelled: string;
            /**
             * Gender
             * @enum {string}
             */
            gender: "male" | "female";
            /** Age */
            age: string;
            /** Manner */
            manner: string;
            /** Looks */
            looks: string;
            /** Home */
            home: string;
            /** Work */
            work: string;
            /** Loves */
            loves: string;
            /** Hates */
            hates: string;
            /**
             * Friend Gender
             * @enum {string}
             */
            friend_gender: "male" | "female";
            /** Table */
            table: string;
            /** Known */
            known?: ("name" | "from" | "work" | "loves" | "hates")[];
            /** Heard */
            heard?: components["schemas"]["SituationHeard"][];
            menu?: components["schemas"]["SituationMenu"] | null;
            back?: components["schemas"]["SituationBack"] | null;
            /** Friend */
            friend?: string | null;
            /** Friend Looks */
            friend_looks?: string | null;
            /** Shared */
            shared?: ("loves" | "hates") | null;
            /** Here */
            here?: ("no" | "now" | "yes") | null;
            /** Told */
            told?: components["schemas"]["SituationTold"][];
            /** Soon */
            soon?: boolean | null;
        };
        /**
         * SituationMenu
         * @description What there is to order at the bar (bar_menu.py), and how the table stands before the next line.
         */
        SituationMenu: {
            /** Money */
            money: string;
            /** Items */
            items: components["schemas"]["SituationMenuItem"][];
            /** Room */
            room: number;
            /** Ordered */
            ordered?: components["schemas"]["SituationMenuCount"][];
            /** Dishes */
            dishes?: string[];
            /**
             * Billed
             * @default false
             */
            billed: boolean;
            /** Treated */
            treated?: boolean | null;
            slip?: components["schemas"]["SituationMenuSlip"] | null;
        };
        /** SituationMenuCount */
        SituationMenuCount: {
            /** Thing */
            thing: string;
            /** Count */
            count: number;
        };
        /** SituationMenuItem */
        SituationMenuItem: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Price */
            price: number;
            /** Drink */
            drink: boolean;
            /**
             * Hated
             * @default false
             */
            hated: boolean;
            /**
             * Loved
             * @default false
             */
            loved: boolean;
        };
        /** SituationMenuSlip */
        SituationMenuSlip: {
            /** Asked */
            asked: string;
            /** Brought */
            brought: string;
        };
        /** SituationMissing */
        SituationMissing: {
            /** Word */
            word: string;
            /** English */
            english: string;
        };
        /**
         * SituationMoment
         * @description A step of a lesson: what the tutor asks about, and how much she helps with it (tutor_lesson.Moment).
         */
        SituationMoment: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "hello" | "try" | "meet" | "again" | "pick" | "memory" | "buy" | "yours" | "bye";
            /** Things */
            things?: components["schemas"]["SituationCounted"][];
            /** Done */
            done?: number[];
            /**
             * Target
             * @default -1
             */
            target: number;
            /**
             * Help
             * @default 0
             */
            help: number;
            /**
             * Other
             * @default
             */
            other: string;
        };
        /** SituationPhraseIn */
        SituationPhraseIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Scene */
            scene: string;
            /** Name */
            name: string;
            /** Lines */
            lines: components["schemas"]["PhraseLineIn"][];
            /** Index */
            index: number;
            /**
             * In Correction
             * @default false
             */
            in_correction: boolean;
            /** Phrase */
            phrase: string;
            /**
             * Simple
             * @default false
             */
            simple: boolean;
            /**
             * In Language
             * @default false
             */
            in_language: boolean;
        };
        /**
         * SituationPicture
         * @description A game with a picture (picture_games.py). A turn says only what the friend may know: of a picture
         *     being described, how many things it has to tell about and how many have been (`told`), what the
         *     friend has drawn, and which of that has a color still to tell (`uncolored`); of a room being
         *     moved into, all of it, and what is still to be carried in; to spot the difference, the friend's
         *     own picture and what has been found; at a stall, all of it (`stall`), as at the bar (`meeting`);
         *     in a lesson, the step it's at (`lesson`); in a role-play, the place and where it has got to (`play`); in a drill, the round being answered (`drill`). The feedback adds `shows`, what the picture shows, and
         *     `off`, what the learner could have said.
         */
        SituationPicture: {
            /**
             * Game
             * @default tell
             * @enum {string}
             */
            game: "tell" | "move" | "differ" | "shop" | "meet" | "lesson" | "play" | "drill";
            /** Things */
            things: number;
            /**
             * Again
             * @default false
             */
            again: boolean;
            /** Drawing */
            drawing?: components["schemas"]["DrawnThing"][];
            /** Shows */
            shows?: string[];
            /** Off */
            off?: string[];
            /** Carrying */
            carrying?: components["schemas"]["DrawnThing"][];
            /** Full */
            full?: components["schemas"]["PictureSpot"][];
            /**
             * Cat
             * @default false
             */
            cat: boolean;
            /** Found */
            found?: string[];
            stall?: components["schemas"]["SituationStall"] | null;
            meeting?: components["schemas"]["SituationMeeting"] | null;
            /** Told */
            told?: number | null;
            /** Uncolored */
            uncolored?: string[] | null;
            /** Draws */
            draws?: number | null;
            /** Undressed */
            undressed?: string[];
            /**
             * Unplaced
             * @default false
             */
            unplaced: boolean;
            /**
             * Weather
             * @default false
             */
            weather: boolean;
            lesson?: components["schemas"]["SituationLesson"] | null;
            play?: components["schemas"]["SituationPlay"] | null;
            drill?: components["schemas"]["SituationDrill"] | null;
        };
        /**
         * SituationPlay
         * @description A role-play with the tutor (acting.py), all of it from the app, as role_play.py wrote it: the place, what there is to
         *     get done and has been, and back at her table, the lines being put right.
         */
        SituationPlay: {
            /** Title */
            title: string;
            /** You */
            you: string;
            /** Who */
            who: string;
            /** Goals */
            goals: string[];
            /** Facts */
            facts?: string[];
            /**
             * Part
             * @enum {string}
             */
            part: "there" | "table";
            /** Done */
            done?: number[];
            /** Fixes */
            fixes?: components["schemas"]["SituationFix"][];
            /**
             * At
             * @default 0
             */
            at: number;
            /**
             * Help
             * @default 0
             */
            help: number;
            /**
             * Tries
             * @default 0
             */
            tries: number;
        };
        /** SituationRoles */
        SituationRoles: {
            /** You */
            you: string;
            /** Them */
            them: string;
            /** Name */
            name: string;
            /**
             * Gender
             * @enum {string}
             */
            gender: "male" | "female";
            /**
             * Age
             * @default
             * @enum {string}
             */
            age: "" | "older" | "same" | "younger";
        };
        /**
         * SituationStall
         * @description A stall and where things stand at it, before the seller's next line.
         */
        SituationStall: {
            /** Place */
            place: string;
            /** First */
            first: string;
            /** Courses */
            courses?: string[];
            /** Rules */
            rules?: string[];
            /** Money */
            money: string;
            /** Most */
            most: number;
            /** Wares */
            wares: components["schemas"]["StallWare"][];
            /** Order */
            order?: components["schemas"]["StallOrder"][];
            /** Counter */
            counter?: components["schemas"]["StallHanded"][];
        };
        /** SituationTold */
        SituationTold: {
            /**
             * Fact
             * @enum {string}
             */
            fact: "name" | "from" | "work" | "loves" | "hates";
            /** What */
            what: string;
            /** Right */
            right: boolean;
        };
        /**
         * SituationWas
         * @description How one of them was the last time the learner talked with this person.
         */
        SituationWas: {
            /**
             * Fact
             * @enum {string}
             */
            fact: "work" | "loves" | "hates";
            /** What */
            what: string;
        };
        /** SlowClipIn */
        SlowClipIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Gender */
            gender: string;
            /** Line */
            line: string;
        };
        /** SpeakingIn */
        SpeakingIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Kind
             * @enum {string}
             */
            kind: "situation" | "lesson" | "talk";
            /** Seconds */
            seconds: number;
            /** Key */
            key: string;
        };
        /** SpeechIn */
        SpeechIn: {
            /** Text */
            text: string;
            /** Voice */
            voice: string;
            /**
             * Rate
             * @default 1
             */
            rate: number;
            /** Language */
            language?: string | null;
            /** Reading */
            reading?: string | null;
            /** Ipa */
            ipa?: string | null;
            /** Words */
            words?: string[] | null;
        };
        /**
         * StageOut
         * @description What a place looks like, in the parts the app draws.
         */
        StageOut: {
            /**
             * Mood
             * @enum {string}
             */
            mood: "talking" | "laughing" | "listening";
            /**
             * Sky
             * @enum {string}
             */
            sky: "day" | "evening" | "night" | "wall" | "green" | "white";
            /**
             * Ground
             * @enum {string}
             */
            ground: "sea" | "lake" | "sand" | "grass" | "street" | "floor" | "tiles";
            /** Lights */
            lights: boolean;
            /**
             * Front
             * @enum {string}
             */
            front: "counter" | "table" | "desk" | "rail" | "car";
            wears: components["schemas"]["Worn"];
            /** Behind */
            behind: components["schemas"]["Standing"][];
            /** Table */
            table: string[];
        };
        /** StallHanded */
        StallHanded: {
            /** Id */
            id: string;
            /** Thing */
            thing: string;
            /**
             * Option
             * @default
             * @enum {string}
             */
            option: "" | "yes" | "no";
        };
        /** StallOrder */
        StallOrder: {
            /** Thing */
            thing: string;
            /**
             * Count
             * @default 0
             */
            count: number;
            /**
             * Option
             * @default
             * @enum {string}
             */
            option: "" | "yes" | "no";
        };
        /**
         * StallWare
         * @description Something on a stall (stall.py), all of it from the app.
         */
        StallWare: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /**
             * Many
             * @default false
             */
            many: boolean;
            /** Sold */
            sold: string;
            /** Word */
            word: string;
            /**
             * Price
             * @default 0
             */
            price: number;
            /**
             * Low
             * @default 0
             */
            low: number;
            /**
             * Per
             * @default
             * @enum {string}
             */
            per: "" | "kilo" | "bunch" | "piece";
            /**
             * Option
             * @default
             */
            option: string;
            /**
             * Handed
             * @default false
             */
            handed: boolean;
            /** Facts */
            facts?: string[];
        };
        /** Standing */
        Standing: {
            /** Drawing */
            drawing: string;
            /**
             * Where
             * @enum {string}
             */
            where: "far left" | "left" | "right" | "far right";
            /**
             * Size
             * @enum {string}
             */
            size: "small" | "medium" | "large";
        };
        /** StoryIn */
        StoryIn: {
            /**
             * About
             * @default
             */
            about: string;
            /**
             * Genre
             * @default any
             * @enum {string}
             */
            genre: "any" | "everyday" | "comedy" | "mystery" | "romance" | "adventure" | "scifi" | "fantasy" | "horror" | "drama" | "news";
        };
        /** SuggestedWordOut */
        SuggestedWordOut: {
            /** Text */
            text: string;
            /** Reading */
            reading: string;
            /** English */
            english: string;
            /** Commonness */
            commonness: string;
            /** Register */
            register: string;
        };
        /** SuggestionOut */
        SuggestionOut: {
            /** Name */
            name: string;
            /** Fit */
            fit: number;
        };
        /** TalkFixOut */
        TalkFixOut: {
            /** Said */
            said: string;
            /** Corrected */
            corrected: string;
            /** Corrected English */
            corrected_english: string;
            /** Note */
            note: string;
            /** New Words */
            new_words?: components["schemas"]["TalkWordOut"][];
            mistake: components["schemas"]["TalkMistakeOut"] | null;
            /** Correction */
            correction?: number | null;
        };
        /** TalkIn */
        TalkIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Topic */
            topic: string;
            /** Text */
            text: string;
            /**
             * Fix
             * @default true
             */
            fix: boolean;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
        };
        /**
         * TalkMistakeOut
         * @description The journal's kind of mistake a fix, or a reply's correction, is of (journal.named_kind).
         */
        TalkMistakeOut: {
            /** Kind */
            kind: string;
            /** Name */
            name: string;
            /** Case */
            case: string | null;
            /** Governor */
            governor: string | null;
        };
        /** TalkOut */
        TalkOut: {
            /** Words */
            words: string[];
            /** Fixes */
            fixes: components["schemas"]["TalkFixOut"][];
        };
        /** TalkWordOut */
        TalkWordOut: {
            /** Word */
            word: string;
            /** English */
            english: string;
        };
        /** ThemeOut */
        ThemeOut: {
            /** Title */
            title: string;
            /** Why */
            why: string;
            /** Word Ids */
            word_ids: string[];
            /** Deck Words */
            deck_words: components["schemas"]["WordOut"][];
            /** New Words */
            new_words: components["schemas"]["WordOut"][];
            /** Questions */
            questions: components["schemas"]["LineOut"][];
            /** Expects */
            expects: components["schemas"]["ExpectOut"][];
            /** Says */
            says: components["schemas"]["LineOut"][];
            /** Unknown */
            unknown: components["schemas"]["WordOut"][];
        };
        /** ThemesIn */
        ThemesIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Words */
            words: components["schemas"]["PoolIn"][];
            /** Weak Spots */
            weak_spots?: string[];
            /** Avoid */
            avoid?: string[];
            /**
             * Stretch
             * @default false
             */
            stretch: boolean;
            /**
             * Topic
             * @default
             */
            topic: string;
            /** Register */
            register?: ("casual" | "everyday" | "formal") | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /**
             * Facts
             * @default
             */
            facts: string;
            /**
             * Said
             * @default
             */
            said: string;
            /** Frames */
            frames?: components["schemas"]["FrameIn"][];
        };
        /** ThemesOut */
        ThemesOut: {
            /** Themes */
            themes: components["schemas"]["ThemeOut"][];
        };
        /** ThingToDraw */
        ThingToDraw: {
            /** Name */
            name: string;
            /** What */
            what: string;
        };
        /** ToTeachListOut */
        ToTeachListOut: {
            /** Points */
            points: components["schemas"]["ToTeachOut"][];
        };
        /** ToTeachOut */
        ToTeachOut: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Kind */
            kind: string;
            /** Case */
            case: string;
            /** Written */
            written: string;
            /** Corrected */
            corrected: string;
            /** At */
            at: string;
        };
        /** TopicImageIn */
        TopicImageIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Image */
            image: string;
            /**
             * Media Type
             * @enum {string}
             */
            media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
        };
        /**
         * TopicOut
         * @description A reading topic as the app lists it, its count and state in the language being shown.
         */
        TopicOut: {
            /** Id */
            id: number;
            /** Name */
            name: string;
            /** Ready */
            ready: number;
            /**
             * State
             * @enum {string}
             */
            state: "ready" | "writing" | "failed" | "idle";
        };
        /** TopicsIn */
        TopicsIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Phrases */
            phrases?: components["schemas"]["GivenIn"][] | null;
            /** Shown */
            shown?: string[];
        };
        /** TranscribeIn */
        TranscribeIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Feed */
            feed: string;
            /** Guid */
            guid: string;
            /**
             * Add
             * @default false
             */
            add: boolean;
        };
        /** TranscriptStateOut */
        TranscriptStateOut: {
            /** State */
            state: string;
            /** Error */
            error?: string | null;
        };
        /** TurnIn */
        TurnIn: {
            /**
             * Asker
             * @enum {string}
             */
            asker: "claude" | "you";
            /** Text */
            text: string;
        };
        /** UnitCardsIn */
        UnitCardsIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Kind
             * @enum {string}
             */
            kind: "listening" | "replying";
            unit: components["schemas"]["UnitIn"];
        };
        /** UnitCardsOut */
        UnitCardsOut: {
            /**
             * State
             * @enum {string}
             */
            state: "ready" | "writing" | "failed" | "off";
            /** Conversations */
            conversations?: components["schemas"]["ConversationOut"][];
            /** Openers */
            openers?: components["schemas"]["OpenerOut"][];
        };
        /**
         * UnitIn
         * @description The unit as the course has it (src/tools/courses.ts).
         */
        UnitIn: {
            /** Id */
            id: string;
            /** Title */
            title: string;
            /** Goal */
            goal: string;
            /** Scene */
            scene: string;
            /** Points */
            points?: string[];
            /** Words */
            words?: components["schemas"]["UnitWordIn"][];
        };
        /** UnitWordIn */
        UnitWordIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
        /** VerbIn */
        VerbIn: {
            /** Entry */
            entry: string;
            /**
             * Reading
             * @default
             */
            reading: string;
        };
        /** VideoAddedOut */
        VideoAddedOut: {
            /** Id */
            id: number;
        };
        /**
         * VideoFollowIn
         * @description A channel or a playlist to follow, as the phone listed it: the server can't reach YouTube, so
         *     what it's called comes from the phone.
         */
        VideoFollowIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "channel" | "playlist";
            /** Source */
            source: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Title */
            title: string;
            /**
             * Author
             * @default
             */
            author: string;
            /**
             * Thumbnail
             * @default
             */
            thumbnail: string;
            /** Seen */
            seen: string[];
        };
        /** VideoFollowOut */
        VideoFollowOut: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "channel" | "playlist";
            /** Source */
            source: string;
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Title */
            title: string;
            /** Author */
            author: string;
            /** Thumbnail */
            thumbnail: string;
            /** Seen */
            seen: string[];
        };
        /** VideoFollowsOut */
        VideoFollowsOut: {
            /** Follows */
            follows: components["schemas"]["VideoFollowOut"][];
        };
        /** VideoIn */
        VideoIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Link */
            link: string;
            captions: components["schemas"]["CaptionsIn"];
        };
        /**
         * VideoPreviewOut
         * @description What adding a video would give, before it's added.
         */
        VideoPreviewOut: {
            /** Video Id */
            video_id: string;
            /** Title */
            title: string;
            /** Channel */
            channel: string;
            /** Generated */
            generated: boolean;
            /** Seconds */
            seconds: number;
            /** Coverage */
            coverage: number;
            /** Words */
            words: number;
            /** New Words */
            new_words: string[];
            /** New Count */
            new_count: number;
            /** Lines */
            lines: number;
            /** Cost Usd */
            cost_usd: number;
        };
        /** VideoSeenIn */
        VideoSeenIn: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "channel" | "playlist";
            /** Source */
            source: string;
            /** Seen */
            seen: string[];
        };
        /**
         * WaniKaniIn
         * @description A word handed off from WaniKani at Guru (store.QueuedWaniKani).
         */
        WaniKaniIn: {
            /** Subject Id */
            subject_id: number;
            /** Given */
            given?: {
                [key: string]: string;
            };
        };
        /** WeekOut */
        WeekOut: {
            /** Reading Seconds */
            reading_seconds: number;
            /** Listening Seconds */
            listening_seconds: number;
            /** Speaking Seconds */
            speaking_seconds: number;
            /** Misses */
            misses: components["schemas"]["MissCountOut"][];
            /** Grammar */
            grammar: components["schemas"]["GrammarMissesOut"][];
            /** Journal */
            journal: components["schemas"]["JournalMissesOut"][];
            /** Situations */
            situations: components["schemas"]["JournalMissesOut"][];
            /** Sentences */
            sentences: components["schemas"]["JournalMissesOut"][];
            /** Talk */
            talk: components["schemas"]["JournalMissesOut"][];
            /** Replies */
            replies: components["schemas"]["JournalMissesOut"][];
        };
        /**
         * WentOut
         * @description How one brought back went, and where it is now (corrections.Went).
         */
        WentOut: {
            /** Id */
            id: number;
            /**
             * Outcome
             * @enum {string}
             */
            outcome: "right" | "missed" | "unused";
            /** Right */
            right: number;
            /**
             * Of
             * @default 3
             */
            of: number;
            /** Days */
            days: number | null;
            /** By */
            by?: number | null;
            /**
             * Looked Up
             * @default false
             */
            looked_up: boolean;
        };
        /** WordIn */
        WordIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Text */
            text: string;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
        };
        /** WordLookupIn */
        WordLookupIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Meaning */
            meaning: string;
        };
        /** WordLookupOut */
        WordLookupOut: {
            /** Words */
            words: components["schemas"]["FoundWordOut"][];
        };
        /** WordMeaningIn */
        WordMeaningIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Word */
            word: string;
            /**
             * English
             * @default
             */
            english: string;
        };
        /** WordOut */
        WordOut: {
            /** Word */
            word: string;
            /** English */
            english: string;
        };
        /** WordSuggestionOut */
        WordSuggestionOut: {
            /** Word */
            word: string;
            /** Meaning */
            meaning: string;
            /** Rank */
            rank: number | null;
            /** Texts */
            texts: number;
        };
        /**
         * WordSuggestionsOut
         * @description The words from texts read, the common words the deck lacks and, for English, the rare words
         *     Claude wrote, each source best first. `written_error` says why Claude's words are missing.
         */
        WordSuggestionsOut: {
            /** Texts */
            texts: components["schemas"]["WordSuggestionOut"][];
            /** Common */
            common: components["schemas"]["WordSuggestionOut"][];
            /** Written */
            written: components["schemas"]["WordSuggestionOut"][];
            /** Written Error */
            written_error: string;
        };
        /** WordsIn */
        WordsIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /**
             * Topic
             * @default
             */
            topic: string;
            /**
             * Facts
             * @default
             */
            facts: string;
            /**
             * Focus
             * @default
             */
            focus: string;
            /** Exclude */
            exclude?: string[];
        };
        /** WordsOut */
        WordsOut: {
            /** Words */
            words: components["schemas"]["SuggestedWordOut"][];
        };
        /** Worn */
        Worn: {
            /**
             * Top
             * @enum {string}
             */
            top: "shirt" | "sweater" | "jacket" | "hoodie" | "stripes" | "rollNeck" | "vNeck";
            /**
             * Color
             * @enum {string}
             */
            color: "red" | "orange" | "yellow" | "green" | "teal" | "light-blue" | "blue" | "navy" | "purple" | "pink" | "brown" | "cream" | "white" | "gray" | "black";
            /**
             * Over
             * @enum {string}
             */
            over: "none" | "apron" | "vest" | "badge" | "sash" | "coat" | "scarf" | "tie";
            /**
             * Over Color
             * @enum {string}
             */
            over_color: "red" | "orange" | "yellow" | "green" | "teal" | "light-blue" | "blue" | "navy" | "purple" | "pink" | "brown" | "cream" | "white" | "gray" | "black";
            /**
             * Head
             * @enum {string}
             */
            head: "none" | "straw" | "cap" | "flower" | "chef" | "helmet";
            /**
             * Head Color
             * @enum {string}
             */
            head_color: "red" | "orange" | "yellow" | "green" | "teal" | "light-blue" | "blue" | "navy" | "purple" | "pink" | "brown" | "cream" | "white" | "gray" | "black";
        };
        /** WriteIn */
        WriteIn: {
            /** Name */
            name: string;
            /**
             * Form
             * @default dialogue
             * @enum {string}
             */
            form: "dialogue" | "story";
            /**
             * Model
             * @default claude-sonnet-5-6
             * @enum {string}
             */
            model: "claude-sonnet-5-6" | "claude-haiku-5-5";
            /**
             * Genre
             * @default any
             * @enum {string}
             */
            genre: "any" | "everyday" | "comedy" | "mystery" | "romance" | "adventure" | "scifi" | "fantasy" | "horror" | "drama" | "news";
        };
        /** YourWordIn */
        YourWordIn: {
            /** Text */
            text: string;
            /** English */
            english: string;
            /** Example */
            example?: string | null;
            /** Example English */
            example_english?: string | null;
        };
        /** YourWordsIn */
        YourWordsIn: {
            /**
             * Language
             * @enum {string}
             */
            language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            /** Narrator */
            narrator?: string | null;
            /** Particle */
            particle?: ("khrap" | "kha") | null;
            /** Speaker */
            speaker?: ("masculine" | "feminine") | null;
            /** Words */
            words: components["schemas"]["YourWordIn"][];
            /**
             * Meaning First
             * @default false
             */
            meaning_first: boolean;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
        };
    };
    check_api_check_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    status_api_status_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    franki_counts_api_franki_counts_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FrankiCountsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    franki_wanikani_api_franki_wanikani_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FrankiWaniKaniIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    franki_crams_api_franki_crams_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FrankiCramsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    topics_api_topics_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TopicOut"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_topic_api_topics_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NewTopic"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TopicOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_topic_api_topics__topic_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    suggestions_api_suggestions_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SuggestionOut"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    next_text_api_topics__topic_id__next_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["NextIn"] | null;
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    shelf_api_shelf_get: {
        parameters: {
            query?: {
                language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    write_api_shelf_write_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WriteIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    start_story_api_story_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoryIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    stories_api_stories_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    story_api_stories__story_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                story_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    pin_story_api_stories__story_id__pin_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                story_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    end_story_api_stories__story_id__end_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                story_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    continue_story_api_stories__story_id__continue_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                story_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    skip_api_texts__text_id__skip_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ear_text_api_ear_text_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EarTextIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EarOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_api_own_texts_preview_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OwnTextIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnPreviewOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_api_own_texts_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OwnTextIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnAddedOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    translate_again_api_texts__text_id__translate_again_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: boolean;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    transcribe_again_api_texts__text_id__transcribe_again_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: boolean;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_books_api_books_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_book_api_books_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BookIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BookAddedOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_book_api_books__book_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                book_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_book_api_books__book_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                book_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_chapter_api_books__book_id__chapters__chapter__preview_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                book_id: number;
                chapter: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ChapterPreviewOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    open_chapter_api_books__book_id__chapters__chapter__post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                book_id: number;
                chapter: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChapterOpenIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: number[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    past_texts_api_texts_get: {
        parameters: {
            query?: {
                story?: number | null;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_texts_api_audit_texts_get: {
        parameters: {
            query?: {
                language?: string | null;
                story?: number | null;
                days?: number | null;
                limit?: number;
                status?: "shown" | "skipped" | "dropped" | "all";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_text_api_audit_texts__text_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    listened_api_texts__text_id__listen_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["ListenIn"] | null;
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_text_api_texts__text_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    line_audio_api_texts__text_id__lines__line__audio_get: {
        parameters: {
            query?: {
                speed?: "normal" | "slow";
            };
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    slow_line_api_texts__text_id__lines__line__slow_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    choose_api_texts__text_id__choice_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChoiceIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reading_api_texts__text_id__reading_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReadingIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    words_api_words_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ranks_api_ranks_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RanksIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RanksOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    clear_word_api_words_clear_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ClearWord"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_lessons_api_audit_lessons_get: {
        parameters: {
            query?: {
                language?: string | null;
                days?: number | null;
                limit?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_lesson_api_audit_lessons__lesson_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_grammar_api_audit_grammar_get: {
        parameters: {
            query?: {
                language?: string | null;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_grammar_page_api_audit_grammar__kind___page_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                kind: "topic" | "point";
                page_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_practice_api_audit_practice_get: {
        parameters: {
            query: {
                kind: "drill" | "sentence" | "vocab" | "meaning" | "sentence_meaning";
                language?: string | null;
                point?: string | null;
                word?: string | null;
                days?: number | null;
                limit?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_conversations_api_audit_conversations_get: {
        parameters: {
            query?: {
                language?: string | null;
                days?: number | null;
                limit?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    audit_conversation_api_audit_conversations__copy_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                copy_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    explain_line_api_texts__text_id__lines__line__explain_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExplainIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    explain_phrase_in_line_api_texts__text_id__lines__line__phrase_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PhraseIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    phrase_chat_api_texts__text_id__lines__line__ask_get: {
        parameters: {
            query: {
                phrase: string;
            };
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: {
                            [key: string]: string;
                        }[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ask_about_phrase_in_line_api_texts__text_id__lines__line__ask_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AskPhraseIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    explain_form_in_line_api_texts__text_id__lines__line__form_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FormExplainIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    settings_api_settings_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    update_settings_api_settings_patch: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SettingsUpdate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    state_api_auto_prepare_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AutoOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    recent_api_auto_prepare_recent_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AutoRecentOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_source_api_auto_prepare_source_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AutoSourceIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    new_videos_api_auto_prepare_new_videos_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NewVideosIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NewVideosOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_video_api_auto_prepare_video_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AutoVideoIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AutoVideoOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    voices_api_voices_get: {
        parameters: {
            query: {
                language: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    speak_api_speech_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SpeechIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    readings_api_readings_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReadingsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: (string | null)[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cast_sample_api_cast_sample_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CastSampleIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cast_scene_api_cast_scene_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CastSceneIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    check_attempt_route_api_production_check_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AttemptIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    sentences_route_api_sentences_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SentencesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    journal_home_api_journal_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
                days?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JournalHomeOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    journal_check_api_journal_check_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["JournalCheckIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JournalEntryOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    journal_entry_api_journal__entry_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                entry_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JournalEntryOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    journal_delete_api_journal__entry_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                entry_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    native_find_api_native_find_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NativeFindIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NativeFindOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    native_audio_api_native_audio_get: {
        parameters: {
            query: {
                title: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_grammar_topics_api_grammar_topics_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_grammar_topic_api_grammar_topics_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GrammarTopicIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_grammar_topic_image_api_grammar_topics_read_image_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TopicImageIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_grammar_topic_api_grammar_topics__topic_id__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_grammar_topic_api_grammar_topics__topic_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    new_grammar_examples_api_grammar_topics__topic_id__examples_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    rewrite_grammar_topic_api_grammar_topics__topic_id__rewrite_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                topic_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_scenes_api_situations_scenes_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": string[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_scene_list_api_situations_scene_list_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ScenesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    corrections_to_say_api_corrections_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CorrectionsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    not_a_mistake_api_corrections__correction_id__dismissed_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                correction_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NotMistakeIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotMistakeOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    corrections_to_teach_api_corrections_points_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ToTeachListOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_setup_api_situations_setup_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SituationIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SetupOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_turn_api_situations_turn_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SituationIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_feedback_api_situations_feedback_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SituationIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_slow_api_situations_slow_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SlowClipIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string | null;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_audio_api_situations_audio__key__get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_place_api_situations_place_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaceIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaceOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_drawings_api_situations_place_drawings_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DrawIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DrawOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_drawing_wrong_api_situations_place_drawings__name__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                name: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_drill_uses_api_situations_drill_uses_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DrillUsesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DrillUsesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    situation_drill_api_situations_drill_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DrillIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DrillOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    explain_conversation_phrase_api_situations_phrase_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SituationPhraseIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ask_about_conversation_phrase_api_situations_ask_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AskSituationPhraseIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    conversation_keep_api_conversations__copy_id__put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                copy_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConversationIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    conversation_remove_api_conversations__copy_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                copy_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    conversations_remove_api_conversations_delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    check_talk_api_talk_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TalkIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TalkOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    lessons_route_api_lessons_get: {
        parameters: {
            query?: {
                language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    make_lesson_api_lessons_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LessonIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    lesson_topics_route_api_lessons_topics_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TopicsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    lesson_words_route_api_lessons_words_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    mark_route_api_lessons__lesson_id__marks_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    heard_route_api_lessons__lesson_id__heard_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    make_review_route_api_lessons_review_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReviewIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    make_words_route_api_lessons_your_words_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["YourWordsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    phrase_audio_route_api_lessons__lesson_id__phrases__index__audio_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
                index: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    lesson_audio_route_api_lessons__lesson_id__audio_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_lesson_route_api_lessons__lesson_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                lesson_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_level_api_level_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LevelOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_ability_api_ability_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
                start: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AbilityOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cram_say_ask_api_cram_say_ask_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["QuestionIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["QuestionOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cram_themes_route_api_cram_themes_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ThemesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ThemesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cram_words_route_api_cram_words_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WordsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cram_phrases_route_api_cram_phrases_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PhrasesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhrasesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    make_mnemonics_api_mnemonics_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MnemonicIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    word_meaning_api_word_meaning_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordMeaningIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string | null;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    ask_card_route_api_ask_card_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AskCardIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: string;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    fix_card_route_api_fix_card_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FixCardIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    wanikani_senses_route_api_wanikani_meanings_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SensesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SensesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    aspect_pair_api_aspect_pair_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AspectIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    conjugations_api_conjugations_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConjugationsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: (string[] | null)[];
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    pronunciations_api_pronunciations_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PronunciationsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PronunciationsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    reading_lines_route_api_reading_lines_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReadingLinesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    glosses_api_glosses_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GlossesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    progress_api_progress_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    input_time_api_input_time_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    stretch_exposure_effect_api_exposure_effect_get: {
        parameters: {
            query?: {
                days?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    costs_api_costs_get: {
        parameters: {
            query?: {
                days?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    log_speaking_api_speaking_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SpeakingIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    log_heard_api_heard_media_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["HeardMediaIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_misses_api_misses_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MissesIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: number;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_week_api_week_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
                start: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeekOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_grammar_api_grammar_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_grammar_choices_api_grammar_choices_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    drill_api_drills_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DrillsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_forms_api_forms_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    grammar_answers_api_grammar_answers_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GrammarAnswersIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    grammar_written_api_grammar_written_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    grammar_rotations_api_grammar_rotations_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    dismiss_rotation_api_grammar_rotations__rotation_id__dismiss_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                rotation_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    undo_rotation_api_grammar_rotations__rotation_id__undo_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                rotation_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_grammar_lesson_api_grammar__point_id__lesson_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                point_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    rewrite_grammar_lesson_api_grammar__point_id__lesson_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                point_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_grammar_point_api_grammar__point_id__get: {
        parameters: {
            query?: {
                examples?: number;
                shuffle?: number | null;
            };
            header?: {
                authorization?: string | null;
            };
            path: {
                point_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    choose_grammar_api_grammar__point_id__put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                point_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GrammarChoice"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_grammar_stretch_api_grammar_stretch_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GrammarStretchIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_difficulty_api_difficulty_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DifficultyIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_grammar_level_api_grammar_level_put: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GrammarLevelIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    known_share_api_podcasts_known_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["KnownIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["KnownListOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_api_podcasts_search_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
                term: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    episodes_api_podcasts_episodes_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LinkIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EpisodesOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    start_transcribe_api_podcasts_transcribe_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TranscribeIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TranscriptStateOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    transcript_state_api_podcasts_transcript_get: {
        parameters: {
            query: {
                feed: string;
                guid: string;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TranscriptStateOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_api_podcasts_preview_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EpisodeIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PodcastPreviewOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_api_podcasts_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EpisodeIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PodcastAddedOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    followed_api_podcasts_follows_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FollowsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    follow_api_podcasts_follow_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FollowIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FollowOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unfollow_api_podcasts_unfollow_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeedIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    move_api_podcasts_move_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MoveIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FollowOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    seen_api_podcasts_seen_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SeenIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_photo_text_api_photos_read_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PhotoTextIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhotoTextOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    line_clip_api_texts__text_id__lines__line__clip_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                text_id: number;
                line: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    shelf_api_videos_shelf_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShelfIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShelfOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    followed_api_videos_follows_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VideoFollowsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    follow_api_videos_follow_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VideoFollowIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VideoFollowOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    unfollow_api_videos_unfollow_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FollowRef"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    seen_api_videos_seen_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VideoSeenIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    preview_api_videos_preview_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VideoIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VideoPreviewOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_api_videos_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VideoIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VideoAddedOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_marks_api_marks_get: {
        parameters: {
            query: {
                kind: "video" | "episode";
                source?: string | null;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarksOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    set_marks_api_marks_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MediaMarkIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarkChangedOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    media_api_media_get: {
        parameters: {
            query: {
                kind: "video" | "episode";
                language?: ("th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok") | null;
                limit?: number;
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShelfMediaListOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_vocab_check_api_vocab_check_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_note_queue_api_note_queue_get: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    add_to_note_queue_api_note_queue_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NoteQueueIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    retry_queued_note_api_note_queue__note_id__retry_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                note_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    use_queued_draft_api_note_queue__note_id__use_draft_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                note_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    remove_queued_note_api_note_queue__note_id__delete: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path: {
                note_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    look_up_api_word_lookup_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WordLookupIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WordLookupOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_unit_cards_api_unit_cards_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UnitCardsIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitCardsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    check_reply_api_unit_cards_reply_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReplyIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReplyOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_word_suggestions_api_word_suggestions_get: {
        parameters: {
            query: {
                language: "th" | "es" | "de" | "fr" | "ru" | "el" | "pl" | "nb" | "ja" | "en" | "tok";
            };
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WordSuggestionsOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    dismiss_word_api_word_suggestions_dismiss_post: {
        parameters: {
            query?: never;
            header?: {
                authorization?: string | null;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DismissWordIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
