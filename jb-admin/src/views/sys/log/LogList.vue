<template>
  <div class="system-page view log-list">
    <PageHeading title="系统日志" :icon="DocumentIcon" description="按操作记录核对经手人和变更内容。" />
    <div class="card system-surface">
      <fs-crud ref="crudRef" v-bind="crudBinding">
        <template #actionbar-left>
        </template>
        <template #search_user_id="{ form }">
            <el-select style="width: 500px" v-model="form.user_id" filterable remote reserve-keyword
              placeholder="请输入用户名搜索" :remote-method="remoteSearchUser" :loading="searchUserLoading" clearable>
              <el-option v-for="item in userOptions" :key="item._id" :label="'@' + item.username" :value="item._id">
                <div class="select_user_item">
                  <el-avatar v-if="item.avatar" :size="24" :src="`${resourceUrl}/${item.avatar}`" />
                  {{ item.label }}
                </div>
              </el-option>
            </el-select>
          </template>
          <template #cell_user_id="{ row }">
            <div>{{ row.user}}</div>
          </template>
        <template #cell_msg="{ row }">
          {{ row.msg }}
          <el-button type="primary" link @click="handleReponseView(row)">
            查看
          </el-button>
        </template>
      </fs-crud>
    </div>
  
    <!-- 日志详情对话框 -->
    <el-dialog
      v-model="dialogVisible"
      title="日志详情"
      width="60%"
      :close-on-click-modal="false"
      class="log-detail-dialog"
    >
      <el-tabs v-model="activeTab">
        <el-tab-pane label="请求参数 (Query)" name="query">
          <div class="tab-header">
            <el-button type="primary" link @click="handleCopy(currentLog.query)">
              <el-icon><Document /></el-icon>
              复制
            </el-button>
          </div>
          <div v-if="Object.keys(currentLog.query || {}).length === 0" class="empty-data">
            暂无请求参数
          </div>
          <vue-json-pretty
            v-else
            :data="currentLog.query || {}"
            :deep="2"
            :show-double-quotes="true"
            :show-length="true"
            :show-line="true"
            :show-icon="true"
          />
        </el-tab-pane>
        <el-tab-pane label="请求体 (Body)" name="body">
          <div class="tab-header">
            <el-button type="primary" link @click="handleCopy(currentLog.body)">
              <el-icon><Document /></el-icon>
              复制
            </el-button>
          </div>
          <div v-if="Object.keys(currentLog.body || {}).length === 0" class="empty-data">
            暂无请求体数据
          </div>
          <vue-json-pretty
            v-else
            :data="currentLog.body || {}"
            :deep="2"
            :show-double-quotes="true"
            :show-length="true"
            :show-line="true"
            :show-icon="true"
          />
        </el-tab-pane>
        <el-tab-pane label="响应内容 (Response)" name="response">
          <div class="tab-header">
            <el-button type="primary" link @click="handleCopy(currentLog.response)">
              <el-icon><Document /></el-icon>
              复制
            </el-button>
          </div>
          <div v-if="Object.keys(currentLog.response || {}).length === 0" class="empty-data">
            暂无响应数据
          </div>
          <vue-json-pretty
            v-else
            :data="currentLog.response || {}"
            :deep="2"
            :show-double-quotes="true"
            :show-length="true"
            :show-line="true"
            :show-icon="true"
          />
        </el-tab-pane>
      </el-tabs>
      <template #footer>
        <span class="dialog-footer">
          <el-button type="primary" @click="dialogVisible = false">
            关闭
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
  </template>
  
  <script setup lang="ts">
import PageHeading from '@/components/PageHeading.vue'
import { Document as DocumentIcon } from '@element-plus/icons-vue'

  import { ref, onMounted } from "vue";
  import { usePageStore } from "@/stores/page";
  import { useFs } from "@fast-crud/fast-crud";
  import createCrudOptions from "./crud";
  import { useRouter } from "vue-router";
  import request from '@/plugin/request';
  import VueJsonPretty from 'vue-json-pretty';
  import 'vue-json-pretty/lib/styles.css';
  import { Document } from '@element-plus/icons-vue';
  import { ElMessage } from 'element-plus';
  
  const router = useRouter();
  const pageStore = usePageStore();
  
  const props = defineProps({});
  const title = ref("系统日志");
  const context: any = { router };
  const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });
  
  // 日志详情相关
  const dialogVisible = ref(false);
  const activeTab = ref('query');
  const currentLog = ref<any>({});
  
  const handleReponseView = (row: any) => {
    currentLog.value = row;
    dialogVisible.value = true;
  }
  
  // 复制功能
  const handleCopy = (data: any) => {
    if (!data || Object.keys(data).length === 0) {
      ElMessage.warning('没有可复制的内容');
      return;
    }
    const text = JSON.stringify(data, null, 2);
    navigator.clipboard.writeText(text).then(() => {
      ElMessage.success('复制成功');
    }).catch(() => {
      ElMessage.error('复制失败');
    });
  }
  
  onMounted(() => {
    pageStore.setTitle({ title: title.value });
    crudExpose.doRefresh();
  });
  
  const resourceUrl = import.meta.env.VITE_APP_RESOURCE_URL;
  const searchUserLoading = ref(false);
  const userOptions = ref<any[]>([]);
  
  async function remoteSearchUser(query: string) {
    if (query) {
      searchUserLoading.value = true;
      try {
        const res = await request({
          url: '/account',
          params: {
            search: query
          }
        }) as any;
        userOptions.value = res.items.map((item: any) => ({
          value: item._id,
          label: `${item.name}(@${item.username})`,
          ...item
        }));
      } catch (error) {
        console.error(error);
      } finally {
        searchUserLoading.value = false;
      }
    } else {
      userOptions.value = [];
    }
  }
  </script>
  
  <style scoped lang="less">
  .log-list {
    width: 100%;
    height: 100%;
  
    .card {
      height: 100%;
    }
  }
  
  .log-detail-dialog {
    :deep(.el-dialog) {
      margin-top: 8vh !important;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
  
      .el-dialog__body {
        padding: 20px;
        flex: 1;
        overflow-y: auto;
      }
    }
  
    .tab-header {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 10px;
    }
  
    .empty-data {
      text-align: center;
      color: #909399;
      padding: 30px 0;
    }
  
    :deep(.vjs-tree) {
      font-size: 14px;
      
      .vjs-tree__node {
        &:hover {
          background-color: #f5f7fa;
        }
      }
    }
  }
  </style>
  