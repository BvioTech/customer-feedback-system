<template>
<div class="log-detail"></div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import request from "@/plugin/request";
import { usePageStore } from "@/stores/page";
import dayjs from "dayjs";

const pageStore = usePageStore();

const props = defineProps({
  id: {
    type: String,
  },
});

const data = ref({});

const title = ref('log详情');

async function getData() {
  const res: any = await request({ url: '/log/' + props.id, method: 'get' });
  data.value = res || {};
  title.value = res.id || '详情';
  pageStore.setTitle({ title: title.value });
}

onMounted(() => {
  getData();
});

</script>

<style lang="less" scoped>
.log-view {

}
</style>
