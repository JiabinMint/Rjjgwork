import { ref } from 'vue'

export function useTable() {
  const currentPage = ref(1)
  const pageSize = ref(10)
  const tableData = ref([])
  const total = ref(0)

  function applyPage(page) {
    tableData.value = page.records
    total.value = page.total
  }

  function setPageSize(size) {
    pageSize.value = size
  }

  return { currentPage, pageSize, tableData, total, applyPage, setPageSize }
}
