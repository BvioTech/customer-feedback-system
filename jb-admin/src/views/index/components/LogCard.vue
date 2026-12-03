<template>
  <div class="logcard card" v-loading="loading">
    <div class="card-head">
      数据变更
      <span style="font-size: 12px; color: #909e99; font-weight: normal">最近20条</span>
      <el-button
        style="float: right"
        type="primary"
        text
        icon="refresh"
        @click="getLogs"
      ></el-button>
    </div>
    <div class="card-scroll">
      <div class="log" v-for="item in logs" :key="item._id">
        <div class="log-item">
          <div class="log-item-title">
            <span class="log-item-title-name">{{
              item.content || `${item.action} ${item.modelName} ${item.modelId}`
            }}</span>
          </div>
          <div class="log-item-content">
            <span class="log-item-content-name">{{ formatUserName(item.user) }}</span>
            <span class="log-item-content-time">{{
              dayjs(item.createdAt).format("MM-DD HH:mm")
            }}</span>
            <div class="spacer"></div>
            <span
              class="log-item-content-action"
              v-if="item.model && item.modelId"
              @click="handleView(item)"
            >
              查看
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import dayjs from "dayjs";
import { ref, onMounted, onUnmounted } from "vue";
import request from "@/plugin/request";
import { useRouter } from "vue-router";
import type { Log } from "@/types/document";

const router = useRouter();

const logs = ref<Log[]>([]);

const loading = ref(false);

const refreshInterval = ref<any>(null);

async function getLogs() {
  loading.value = true;
  request({
    url: "/log",
    method: "GET",
    params: {
      populate: "user",
    },
  })
    .then((res) => {
      logs.value = res.items as Log[];
    })
    .finally(() => {
      loading.value = false;
    });
  loading.value = false;
}

function formatUserName(user: any) {
  if (user) {
    return user.username;
  }
  return "未知用户";
}

function handleView(item: any) {}

onMounted(() => {
  // getLogs();
  //   create interval
  // refreshInterval.value = setInterval(() => {
  //   getLogs();
  // }, 1000 * 60 * 5);
});

onUnmounted(() => {
  clearInterval(refreshInterval.value);
});
</script>

<style lang="less">
.logcard {
  flex: 1;
  height: calc(100% - 600px);
  margin-top: 10px;

  .log {
    &-item {
      padding: 6px 10px 4px 0;
      border-bottom: 1px solid #e8e8e8;

      &-title {
        display: flex;
        justify-content: space-between;

        &-name {
          font-size: 14px;
          color: #333;
        }

        &-time {
          font-size: 12px;
          color: #999;
        }
      }

      &-content {
        display: flex;
        margin-top: 4px;

        &-name {
          font-size: 12px;
          color: #999;
          position: relative;
          margin-right: 20px;

          &::after {
            content: "";
            position: absolute;
            width: 1px;
            height: 12px;
            background: #999;
            right: -10px;
            top: 4px;
          }
        }

        &-time {
          font-size: 12px;
          color: #999;
        }

        &-action {
          font-size: 12px;
          color: #409eff;
          cursor: pointer;
        }
      }
    }
  }
}
</style>
