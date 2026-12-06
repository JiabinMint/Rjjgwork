import { ref } from 'vue'

export function useDialog(form = ref({})) {
  const visible = ref(false)

  function open(record = {}) {
    form.value = { ...record }
    visible.value = true
  }

  function close() {
    visible.value = false
  }

  return { visible, form, open, close }
}
