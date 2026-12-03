<template>
    <div class="system-page view dict">
        <PageHeading title="字典管理" :icon="NotebookIcon" description="维护系统字典及可选值。" />
    <div class="card system-surface">
            <fs-crud ref="crudRef" v-bind="crudBinding"></fs-crud>
        </div>
    </div>
</template>

<script setup lang="ts">
import PageHeading from '@/components/PageHeading.vue'
import { Notebook as NotebookIcon } from '@element-plus/icons-vue'

import { ref, onMounted } from "vue";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";

const title = ref("字典管理");

const context: any = {};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

onMounted(() => {
    crudExpose.doRefresh();
});

</script>

<style scoped lang="less">
.dict {
    width: 100%;
    height: 100%;

    .card {
        height: 100%
    }
}
</style>