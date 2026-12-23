<template>
  <!-- A click anywhere closes, the buttons included: their clicks bubble up.
       Escape is the browser's own. Both end in the dialog's "close" event. -->
  <dialog ref="dialog" class="greeting" aria-labelledby="greeting-title" @click="dialog?.close()" @close="emit('closed')">
    <div class="greeting-content">
      <!-- Decorative: the heading carries the message. -->
      <svg class="santa" viewBox="0 0 240 250" aria-hidden="true">
        <!-- beard -->
        <path fill="#fff" d="M42 108 C28 138 30 172 50 192 C56 214 78 226 92 226 C100 240 112 246 120 246 C128 246 140 240 148 226 C162 226 184 214 190 192 C210 172 212 138 198 108 Z"/>
        <!-- face -->
        <path fill="#f6cba8" d="M62 96 H178 V136 C178 168 152 186 120 186 C88 186 62 168 62 136 Z"/>
        <!-- cheeks -->
        <circle cx="80" cy="149" r="11" fill="#ee9a86"/>
        <circle cx="160" cy="149" r="11" fill="#ee9a86"/>
        <!-- eyebrows and smiling eyes -->
        <g fill="none" stroke-linecap="round">
          <path stroke="#fff" stroke-width="7" d="M80 121 Q91 113 102 119 M138 119 Q149 113 160 121"/>
          <path stroke="#3b2a22" stroke-width="5" d="M83 137 Q92 126 101 137 M139 137 Q148 126 157 137"/>
        </g>
        <!-- lower beard, open smile, moustache, nose -->
        <path fill="#fff" d="M60 150 C74 164 96 160 120 160 C144 160 166 164 180 150 L184 190 C160 214 80 214 56 190 Z"/>
        <g class="santa-mouth">
        <path fill="#8c1f1f" d="M95 166 Q120 173 145 166 C144 188 133 197 120 197 C107 197 96 188 95 166 Z"/>
        <path fill="#e8706a" d="M105 189 Q120 179 135 189 Q129 197 120 197 Q111 197 105 189 Z"/>
        </g>
        <path fill="#fff" stroke="#dfe6da" stroke-width="2" stroke-linejoin="round" d="M120 153 C108 143 88 148 82 158 C77 166 68 167 62 163 C68 181 102 182 120 167 C138 182 172 181 178 163 C172 167 163 166 158 158 C152 148 132 143 120 153 Z"/>
        <ellipse cx="120" cy="144" rx="13" ry="11" fill="#e58b74"/>
        <!-- hat, fold, brim, bobble -->
        <path fill="#d0312d" stroke="#fff" stroke-width="4" stroke-linejoin="round" d="M50 92 C54 44 90 10 136 12 C178 14 206 46 212 92 C204 78 194 70 182 68 L188 92 Z"/>
        <path fill="none" stroke="#a82420" stroke-width="4" stroke-linecap="round" d="M182 68 C176 54 166 45 154 41"/>
        <rect x="38" y="78" width="164" height="30" rx="15" fill="#fff" stroke="#dfe6da" stroke-width="2"/>
        <circle cx="212" cy="100" r="17" fill="#fff" stroke="#dfe6da" stroke-width="2"/>
      </svg>
      <h1 id="greeting-title">Hoho, Merry Christmas</h1>
      <button type="button" class="greeting-continue" autofocus>Continue</button>
    </div>
    <button type="button" class="greeting-mute" @click="muteGreetingToday">Don’t show again today</button>
  </dialog>
</template>

<script setup lang="ts">
// The full-screen Christmas greeting: a native modal dialog, so the page behind
// is inert and the greeting lies above toasts and overlays (design D3 of #38).
import { onMounted, useTemplateRef } from 'vue'
import { muteGreetingToday } from '../christmas'

const emit = defineEmits<{ closed: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

onMounted(() => dialog.value?.showModal())
</script>
